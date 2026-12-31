import http from 'node:http';
import net from 'node:net';

const HOST = process.env.MOCK_PLC_HOST || '127.0.0.1';
const PORT = Number(process.env.MOCK_PLC_PORT || 1102);
const HTTP_PORT = Number(process.env.MOCK_PLC_HTTP_PORT || 1103);
const STEP_MS = Number(process.env.MOCK_PLC_STEP_MS || 2000); // 2 seconds default
const ALWAYS_ON = process.argv.includes('--always-on') || process.env.MOCK_PLC_ALWAYS_ON === '1';

// S7 Memory area buffers matching both legacy DB1 and client PLC_1 CSV tags
const areaI = Buffer.alloc(512);     // 0x81 (%IW96..%IW190)
const areaQ = Buffer.alloc(512);     // 0x82 (%QW160..%QW162)
const areaM = Buffer.alloc(16384);   // 0x83 (%M50.., %MD500..%MD8032, %MW6000..%MW8055)
const db1 = Buffer.alloc(256);       // 0x84 DB1
const db2 = Buffer.alloc(2048);      // 0x84 DB2

let tick = 0;
let externalFeedExpiresAt = 0;
let sensorExtras = null;
let lastSensorState = { Temperature: 0, Pressure: 0, MotorStatus: false };
let totalizerAccum = {
  ft1: 1240.5, ft2: 980.2, ft3: 3420.0, ft4: 2890.4,
  ft5: 1450.0, ft6: 6400.0, ft7: 4120.8, ft8: 512.3, ft9: 398.1,
  kwh: 48250,
};

function writeScalingAndAnalogInt(rawAddrByte, sclAddrByte, schAddrByte, engVal, low, high) {
  areaM.writeFloatBE(high, schAddrByte);
  areaM.writeFloatBE(low, sclAddrByte);
  const ratio = high > low ? (engVal - low) / (high - low) : 0;
  const counts = Math.max(0, Math.min(27648, Math.round(ratio * 27648)));
  areaI.writeInt16BE(counts, rawAddrByte);
}

function writeDefaultCsvScaling() {
  // Initialize scaling ranges matching CSV tags so scaled calculations work immediately
  const ttScales = [
    [96, 1008, 1004, 28.4, 0, 100],   // TT_01 Filtrate water
    [98, 1012, 1016, 31.2, 0, 100],   // TT_02 Soft water
    [100, 1020, 1024, 6.8, -10, 50],  // TT_03 Chilled water
    [102, 1028, 1032, 8.1, -10, 50],  // TT_04 Chilled water retrograder
    [104, 1036, 1040, 91.5, 0, 200],  // TT_05 Steam line
    [106, 1044, 1048, 88.2, 0, 150],  // TT_06 PHE outlet
    [108, 1052, 1056, 175.8, 0, 250], // TT_07 Oil tank FF
    [110, 1060, 1064, 174.1, 0, 250], // TT_08 Oil tank SP
  ];
  for (const [iw, scl, sch, val, lo, hi] of ttScales) {
    writeScalingAndAnalogInt(iw, scl, sch, val, lo, hi);
  }

  const ptScales = [
    [176, 1068, 1072, 3.2, 0, 10],   // PT_01 Filtrate water
    [178, 1076, 1080, 3.5, 0, 10],   // PT_02 Soft water
    [180, 1084, 1088, 2.8, 0, 10],   // PT_03 Chilled water
    [182, 1092, 1096, 6.9, 0, 12],   // PT_04 Air line
    [184, 1100, 1104, 14.8, 0, 25],  // PT_05 Steam line header
    [186, 1108, 1112, 12.4, 0, 25],  // PT_06 Steam accumulator
    [188, 1116, 1120, 8.6, 0, 16],   // PT_07 Steam dryer
    [190, 1124, 1128, 4.1, 0, 10],   // PT_08
    [128, 1132, 1136, 5.4, 0, 16],   // PT_09 Blancher FF & SP
    [130, 1140, 1144, 6.2, 0, 16],   // PT_10 Fryer steam
  ];
  for (const [iw, scl, sch, val, lo, hi] of ptScales) {
    writeScalingAndAnalogInt(iw, scl, sch, val, lo, hi);
  }

  const ftScales = [
    [1148, 1152, 0, 4000],  // FT_01 HP Steam (kg/hr)
    [1156, 1160, 0, 4000],  // FT_02 Condensate (Ltr/hr)
    [1164, 1168, 0, 30],    // FT_03 Raw Water (m3/h)
    [1172, 1176, 0, 30],    // FT_04 Soft Water (m3/h)
    [1180, 1184, 0, 20],    // FT_05 RO Water (m3/h)
    [1188, 1192, 0, 250],   // FT_06 Air Line (Nm3/h)
    [1196, 1200, 0, 40],    // FT_07 Chilled Water (m3/h)
    [1204, 1208, 0, 0.2],   // FT_08 Veg Oil FF (m3/h)
    [1214, 1218, 0, 0.2],   // FT_09 Veg Oil SP (m3/h)
  ];
  for (const [sclByte, schByte, lo, hi] of ftScales) {
    areaM.writeFloatBE(lo, sclByte);
    areaM.writeFloatBE(hi, schByte);
  }
}

function writeCsvSensorValues(temperature, pressure, motorOn, extras = {}) {
  writeDefaultCsvScaling();
  const wA = Math.sin(tick * 0.35);
  const wB = Math.cos(tick * 0.25);

  const ttOffsets = {
    TT_01: 96, TT_02: 98, TT_03: 100, TT_04: 102,
    TT_05: 104, TT_06: 106, TT_07: 108, TT_08: 110,
  };
  const ttBase = {
    TT_01: [28.4 + wA * 1.1, 0, 100, 1008, 1004],
    TT_02: [31.2 + wB * 0.9, 0, 100, 1012, 1016],
    TT_03: [extras?.loops?.chw ?? (6.8 + wB * 0.4), -10, 50, 1020, 1024],
    TT_04: [8.1 + wA * 0.5, -10, 50, 1028, 1032],
    TT_05: [temperature, 0, 200, 1036, 1040],
    TT_06: [extras?.loops?.dry ?? (temperature - 3.2), 0, 150, 1044, 1048],
    TT_07: [extras?.loops?.fry ?? (175.8 + wA * 1.2), 0, 250, 1052, 1056],
    TT_08: [174.1 + wB * 1.1, 0, 250, 1060, 1064],
  };
  for (const [tag, [defVal, lo, hi, scl, sch]] of Object.entries(ttBase)) {
    const val = extras?.sensors?.temperatures?.[tag] ?? defVal;
    writeScalingAndAnalogInt(ttOffsets[tag], scl, sch, val, lo, hi);
  }

  const ptOffsets = {
    PT_01: 176, PT_02: 178, PT_03: 180, PT_04: 182, PT_05: 184,
    PT_06: 186, PT_07: 188, PT_08: 190, PT_09: 128, PT_10: 130,
  };
  const ptBase = {
    PT_01: [3.2 + wA * 0.2, 0, 10, 1068, 1072],
    PT_02: [3.5 + wB * 0.2, 0, 10, 1076, 1080],
    PT_03: [2.8 + wA * 0.15, 0, 10, 1084, 1088],
    PT_04: [6.9 + wB * 0.25, 0, 12, 1092, 1096],
    PT_05: [pressure, 0, 25, 1100, 1104],
    PT_06: [12.4 + wA * 0.5, 0, 25, 1108, 1112],
    PT_07: [8.6 + wB * 0.4, 0, 16, 1116, 1120],
    PT_08: [4.1 + wA * 0.2, 0, 10, 1124, 1128],
    PT_09: [5.4 + wB * 0.3, 0, 16, 1132, 1136],
    PT_10: [6.2 + wA * 0.3, 0, 16, 1140, 1144],
  };
  for (const [tag, [defVal, lo, hi, scl, sch]] of Object.entries(ptBase)) {
    const val = extras?.sensors?.pressures?.[tag] ?? defVal;
    writeScalingAndAnalogInt(ptOffsets[tag], scl, sch, val, lo, hi);
  }

  // Scaled flows %MD8000..%MD8032 (Real) + raw %IW132..%IW148 (Int)
  const flowOverrides = extras?.sensors?.flows || {};
  const steamKgh = flowOverrides.FT1_SAI ?? (motorOn
    ? (extras?.utilities?.steam != null ? extras.utilities.steam * 1000 : +(2280 + wA * 140).toFixed(1))
    : 0);
  const steamLine2 = flowOverrides.FT2_SAI ?? +(steamKgh * 0.78).toFixed(1);
  const rawWatM3 = flowOverrides.FT3_SAI ?? (motorOn ? (extras?.utilities?.freshWater ?? +(9.8 + wB * 0.6).toFixed(2)) : 0);
  const softWatM3 = flowOverrides.FT4_SAI ?? (motorOn ? (extras?.utilities?.hotWater ?? +(14.7 + wA * 0.7).toFixed(2)) : 0);
  const roWatM3 = flowOverrides.FT5_SAI ?? (motorOn ? +(6.2 + wB * 0.4).toFixed(2) : 0);
  const chwM3 = flowOverrides.FT7_SAI ?? (motorOn ? (extras?.utilities?.chilledWater ?? +(19.6 + wB * 0.9).toFixed(2)) : 0);
  const oilTotalLph = extras?.utilities?.palmOil ?? +(49.5 + wA * 3.2).toFixed(1);
  const ffOilM3 = flowOverrides.FT8_SAI ?? (motorOn ? +(oilTotalLph * 0.6 / 1000).toFixed(4) : 0);
  const spOilM3 = flowOverrides.FT9_SAI ?? (motorOn ? +(oilTotalLph * 0.4 / 1000).toFixed(4) : 0);
  const airNm3 = flowOverrides.FT6_SAI ?? (motorOn ? +(112 + wA * 6).toFixed(1) : 12);

  areaM.writeFloatBE(softWatM3, 8000);         // FT4_SAI
  areaM.writeFloatBE(roWatM3, 8004);           // FT5_SAI
  areaM.writeFloatBE(steamKgh, 8008);          // FT1_SAI
  areaM.writeFloatBE(steamLine2, 8012);        // FT2_SAI
  areaM.writeFloatBE(rawWatM3, 8016);          // FT3_SAI
  areaM.writeFloatBE(chwM3, 8020);             // FT7_SAI
  areaM.writeFloatBE(ffOilM3, 8024);           // FT8_SAI
  areaM.writeFloatBE(spOilM3, 8028);           // FT9_SAI
  areaM.writeFloatBE(airNm3, 8032);            // FT6_SAI

  // Raw %IW132..%IW148 analog counts proportional to flows
  const rawFlows = [
    [132, steamKgh, 4000],
    [134, steamLine2, 4000],
    [136, rawWatM3, 30],
    [138, softWatM3, 30],
    [140, roWatM3, 20],
    [142, airNm3, 250],
    [144, chwM3, 40],
    [146, ffOilM3, 0.2],
    [148, spOilM3, 0.2],
  ];
  for (const [iwAddr, val, maxSpan] of rawFlows) {
    const cnt = Math.max(0, Math.min(27648, Math.round((val / maxSpan) * 27648)));
    areaI.writeInt16BE(cnt, iwAddr);
  }

  // Totalizers %MD1500..%MD1564 (Real)
  if (motorOn) {
    totalizerAccum.ft1 += steamKgh / 1800;
    totalizerAccum.ft2 += steamLine2 / 1800;
    totalizerAccum.ft3 += rawWatM3 / 1800;
    totalizerAccum.ft4 += softWatM3 / 1800;
    totalizerAccum.ft5 += roWatM3 / 1800;
    totalizerAccum.ft6 += airNm3 / 1800;
    totalizerAccum.ft7 += chwM3 / 1800;
    totalizerAccum.ft8 += ffOilM3 / 1800;
    totalizerAccum.ft9 += spOilM3 / 1800;
    totalizerAccum.kwh += 1;
  }
  areaM.writeFloatBE(totalizerAccum.ft1, 1500);
  areaM.writeFloatBE(totalizerAccum.ft2, 1508);
  areaM.writeFloatBE(totalizerAccum.ft3, 1516);
  areaM.writeFloatBE(totalizerAccum.ft4, 1524);
  areaM.writeFloatBE(totalizerAccum.ft5, 1532);
  areaM.writeFloatBE(totalizerAccum.ft6, 1540);
  areaM.writeFloatBE(totalizerAccum.ft7, 1548);
  areaM.writeFloatBE(totalizerAccum.ft8, 1556);
  areaM.writeFloatBE(totalizerAccum.ft9, 1564);

  // Power Meter PAC3200 %MD500..%MD644, %MD3050, %MD3054
  const kwVal = motorOn ? (extras?.utilities?.kwh ?? +(276 + wB * 9).toFixed(1)) : 8.5;
  const pf = extras?.power?.powerFactor ?? 0.94;
  const kva = +(kwVal / pf).toFixed(2);
  const kvar = +(Math.sqrt(Math.max(0, kva * kva - kwVal * kwVal))).toFixed(2);
  const amp = +(kwVal * 1000 / (1.732 * 415 * pf)).toFixed(1);

  areaM.writeFloatBE(+(238.4 + wA * 1.5).toFixed(1), 500); // VOLTAGE-1 P-N
  areaM.writeFloatBE(+(239.1 + wB * 1.3).toFixed(1), 504); // VOLTAGE-2 P-N
  areaM.writeFloatBE(+(237.8 + wA * 1.1).toFixed(1), 508); // VOLTAGE-3 P-N
  areaM.writeFloatBE(413.5, 512); // voltage p_p
  areaM.writeFloatBE(414.2, 516); // voltage p2_p2
  areaM.writeFloatBE(412.8, 520); // voltage p3_p3
  areaM.writeFloatBE(amp, 524);   // CURRENT-1
  areaM.writeFloatBE(+(amp * 0.98).toFixed(1), 528); // CURRENT-2
  areaM.writeFloatBE(+(amp * 1.01).toFixed(1), 532); // CURRENT-3
  areaM.writeFloatBE(50.0, 608);  // FREQUNCY_PAC3200
  areaM.writeFloatBE(kva, 624);
  areaM.writeFloatBE(kwVal, 628); // KW_ACTIVE_POWER
  areaM.writeFloatBE(kvar, 632);
  areaM.writeFloatBE(pf, 636);
  areaM.writeFloatBE(2.1, 640);   // Current Unbalance Worst
  areaM.writeFloatBE(0.8, 644);   // Voltage Unbalance L-N Worst
  areaM.writeFloatBE(kwVal, 3050); // KW
  areaM.writeInt32BE(Math.round(totalizerAccum.kwh), 3054); // KWH (DInt)

  // PID Setpoints & Outputs
  areaM.writeFloatBE(7.0, 2500); // SP_PID1
  areaM.writeFloatBE(90.0, 2050); // SP_PID2
  areaM.writeInt16BE(motorOn ? 62 : 0, 6000); // PID_1
  areaM.writeInt16BE(motorOn ? 74 : 0, 8010); // PID_2
  areaM.writeInt16BE(motorOn ? 64 : 0, 8050); // pid_1.1
  areaM.writeInt16BE(motorOn ? 76 : 0, 8055); // pid_2.2
  areaQ.writeInt16BE(motorOn ? 17141 : 0, 160); // AO_PID_1
  areaQ.writeInt16BE(motorOn ? 20459 : 0, 162); // AO_PID_2
}

function writeDb1Values(temperature, pressure, motorOn, extras = {}) {
  const t = Number(temperature);
  const p = Number(pressure);
  const m = Boolean(motorOn);

  db1.writeFloatBE(t, 0);
  db1.writeFloatBE(p, 4);
  db1.writeUInt8(m ? 0x01 : 0x00, 8);
  writeCsvSensorValues(t, p, m, extras);

  lastSensorState = { Temperature: t, Pressure: p, MotorStatus: m };
  return lastSensorState;
}

function updateSensorSimulation() {
  if (Date.now() <= externalFeedExpiresAt) {
    return { tick, skippedForExternalFeed: true, ...lastSensorState };
  }

  tick += 1;
  const phase = tick % 28;
  const motorOn = ALWAYS_ON ? true : phase < 20;

  const waveA = Math.sin(tick * 0.35);
  const waveB = Math.cos(tick * 0.25);

  const temperature = motorOn
    ? +(89.5 + waveA * 6.2).toFixed(2)
    : +(35.0 + waveA * 2.5).toFixed(2);
  const pressure = motorOn
    ? +(14.6 + waveB * 1.1).toFixed(2)
    : +(1.2 + waveB * 0.6).toFixed(2);

  writeDb1Values(temperature, pressure, motorOn, sensorExtras || {});
  return { tick, temperature, pressure, motorOn };
}

function buildTpkt(payload) {
  const buf = Buffer.alloc(4 + payload.length);
  buf.writeUInt8(0x03, 0);
  buf.writeUInt8(0x00, 1);
  buf.writeUInt16BE(4 + payload.length, 2);
  payload.copy(buf, 4);
  return buf;
}

function handleCotpConnect(packet) {
  const cotpLen = packet.readUInt8(4);
  const cotpPayload = Buffer.from(packet.subarray(4, 5 + cotpLen));
  cotpPayload.writeUInt8(0xd0, 1);
  return buildTpkt(cotpPayload);
}

function getAreaBuffer(area, dbNumber) {
  if (area === 0x81) return areaI;
  if (area === 0x82) return areaQ;
  if (area === 0x83) return areaM;
  if (area === 0x84) return dbNumber === 2 ? db2 : db1;
  return null;
}

function handleS7Job(packet) {
  const seqNum = packet.readUInt16BE(11);
  const paramLen = packet.readUInt16BE(13);
  const s7Params = packet.subarray(17, 17 + paramLen);
  const fnCode = s7Params.readUInt8(0);

  if (fnCode === 0xf0) {
    const maxAmqCalling = s7Params.length >= 4 ? s7Params.readUInt16BE(2) : 1;
    const maxAmqCalled = s7Params.length >= 6 ? s7Params.readUInt16BE(4) : 1;
    const pduLen = s7Params.length >= 8 ? Math.min(240, s7Params.readUInt16BE(6)) : 240;

    const respParams = Buffer.alloc(8);
    respParams.writeUInt8(0xf0, 0);
    respParams.writeUInt8(0x00, 1);
    respParams.writeUInt16BE(maxAmqCalling, 2);
    respParams.writeUInt16BE(maxAmqCalled, 4);
    respParams.writeUInt16BE(pduLen, 6);

    const cotpDt = Buffer.from([0x02, 0xf0, 0x80]);
    const s7Hdr = Buffer.alloc(12);
    s7Hdr.writeUInt8(0x32, 0);
    s7Hdr.writeUInt8(0x03, 1);
    s7Hdr.writeUInt16BE(0x0000, 2);
    s7Hdr.writeUInt16BE(seqNum, 4);
    s7Hdr.writeUInt16BE(respParams.length, 6);
    s7Hdr.writeUInt16BE(0, 8);
    s7Hdr.writeUInt16BE(0x0000, 10);

    return buildTpkt(Buffer.concat([cotpDt, s7Hdr, respParams]));
  }

  if (fnCode === 0x04) {
    const itemCount = s7Params.readUInt8(1);
    const dataChunks = [];

    for (let i = 0; i < itemCount; i++) {
      const off = 2 + i * 12;
      const spec = s7Params.subarray(off, off + 12);
      const transportSize = spec.readUInt8(3);
      const reqCount = spec.readUInt16BE(4);
      const dbNum = spec.readUInt16BE(6);
      const area = spec.readUInt8(8);
      const addrBits = (spec.readUInt8(9) << 16) | spec.readUInt16BE(10);
      const byteOff = addrBits >> 3;
      const bitOff = addrBits & 0x07;
      const targetBuf = getAreaBuffer(area, dbNum);

      let slice;
      let respTs;
      let bitLen;

      if (transportSize === 0x01) {
        const val = targetBuf && byteOff < targetBuf.length ? (targetBuf[byteOff] >> bitOff) & 0x01 : 0;
        slice = Buffer.from([val]);
        respTs = 0x03;
        bitLen = 1;
      } else {
        const byteCount = Math.max(1, reqCount);
        slice = Buffer.alloc(byteCount);
        if (targetBuf && byteOff < targetBuf.length) {
          targetBuf.copy(slice, 0, byteOff, Math.min(targetBuf.length, byteOff + byteCount));
        }
        respTs = 0x04;
        bitLen = byteCount * 8;
      }

      const itemHdr = Buffer.from([0xff, respTs, (bitLen >> 8) & 0xff, bitLen & 0xff]);
      dataChunks.push(itemHdr, slice);
      if (slice.length % 2 === 1 && i < itemCount - 1) {
        dataChunks.push(Buffer.from([0x00]));
      }
    }

    const respParams = Buffer.from([0x04, itemCount]);
    const respData = Buffer.concat(dataChunks);
    const cotpDt = Buffer.from([0x02, 0xf0, 0x80]);
    const s7Hdr = Buffer.alloc(12);
    s7Hdr.writeUInt8(0x32, 0);
    s7Hdr.writeUInt8(0x03, 1);
    s7Hdr.writeUInt16BE(0x0000, 2);
    s7Hdr.writeUInt16BE(seqNum, 4);
    s7Hdr.writeUInt16BE(respParams.length, 6);
    s7Hdr.writeUInt16BE(respData.length, 8);
    s7Hdr.writeUInt16BE(0x0000, 10);

    return buildTpkt(Buffer.concat([cotpDt, s7Hdr, respParams, respData]));
  }

  return null;
}

const initial = updateSensorSimulation();
const simTimer = setInterval(() => {
  const s = updateSensorSimulation();
  if (!s.skippedForExternalFeed && !process.env.MOCK_PLC_QUIET) {
    console.log(
      `[Mock S7 PLC] self-sim tick=${s.tick} Temp=${s.temperature} °C | Pressure=${s.pressure} bar | MotorStatus=${s.motorOn}`
    );
  }
}, STEP_MS);

const s7Server = net.createServer((socket) => {
  let rx = Buffer.alloc(0);

  socket.on('data', (chunk) => {
    rx = Buffer.concat([rx, chunk]);
    while (rx.length >= 4) {
      const tpktLen = rx.readUInt16BE(2);
      if (tpktLen < 7 || rx.length < tpktLen) break;
      const packet = rx.subarray(0, tpktLen);
      rx = rx.subarray(tpktLen);

      const pduType = packet.readUInt8(5);
      if (pduType === 0xe0) {
        socket.write(handleCotpConnect(packet));
      } else if (pduType === 0xf0 && packet.length >= 18 && packet.readUInt8(7) === 0x32) {
        const resp = handleS7Job(packet);
        if (resp) socket.write(resp);
      }
    }
  });

  socket.on('error', () => {});
});

const httpServer = http.createServer((req, res) => {
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'GET' && req.url === '/sensor-state') {
    const active = Date.now() <= externalFeedExpiresAt;
    res.writeHead(200);
    return res.end(
      JSON.stringify({
        success: true,
        externalFeedActive: active,
        db1: {
          Temperature: +db1.readFloatBE(0).toFixed(4),
          Pressure: +db1.readFloatBE(4).toFixed(4),
          MotorStatus: (db1.readUInt8(8) & 0x01) === 1,
        },
        extras: active ? sensorExtras : null,
      })
    );
  }

  if (req.method === 'POST' && req.url === '/sensor-feed') {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
    });
    req.on('end', () => {
      try {
        const body = JSON.parse(raw || '{}');
        const t = Number(body.Temperature);
        const p = Number(body.Pressure);
        if (!Number.isFinite(t) || !Number.isFinite(p) || typeof body.MotorStatus !== 'boolean') {
          res.writeHead(400);
          return res.end(
            JSON.stringify({
              success: false,
              error: 'Temperature (number), Pressure (number), and MotorStatus (boolean) are required',
            })
          );
        }
        tick += 1;
        const written = writeDb1Values(t, p, body.MotorStatus, body);
        const ttlMs = Number.isFinite(Number(body.ttlMs)) && Number(body.ttlMs) > 1000
          ? Number(body.ttlMs)
          : 60000;
        externalFeedExpiresAt = Date.now() + ttlMs;
        sensorExtras = {
          ...(body.production ? { production: body.production } : {}),
          ...(body.utilities ? { utilities: body.utilities } : {}),
          ...(body.totals ? { totals: body.totals } : {}),
          ...(body.cost ? { cost: body.cost } : {}),
          simulated: true,
        };
        if (!process.env.MOCK_PLC_QUIET) {
          console.log(
            `[Mock S7 PLC] S7 memory updated by Sensor Feed -> Temp=${written.Temperature}°C | Pressure=${written.Pressure} bar | MotorStatus=${written.MotorStatus}`
          );
        }
        res.writeHead(200);
        return res.end(JSON.stringify({ success: true, db1: written }));
      } catch (err) {
        res.writeHead(400);
        return res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  res.writeHead(404);
  res.end(JSON.stringify({ success: false, error: 'Not found' }));
});

s7Server.listen(PORT, HOST, () => {
  console.log(
    `Mock Siemens S7 PLC S7-TCP listening on ${HOST}:${PORT} (supports DB1, DB2, %I, %Q, %M; initial: Temp=${initial.temperature}°C, Pressure=${initial.pressure} bar, MotorStatus=${initial.motorOn})`
  );
});

httpServer.listen(HTTP_PORT, HOST, () => {
  console.log(`Mock Siemens S7 PLC Sensor Feed listening on http://${HOST}:${HTTP_PORT}/sensor-feed`);
});

const shutdown = () => {
  clearInterval(simTimer);
  s7Server.close(() => {
    httpServer.close(() => process.exit(0));
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
