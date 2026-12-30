import http from 'node:http';

const API_BASE = process.env.API_BASE_URL || 'http://127.0.0.1:5000';
const MOCK_PLC_FEED_URL = process.env.MOCK_PLC_FEED_URL || 'http://127.0.0.1:1103/sensor-feed';
const INTERVAL_MS = Number(process.env.GEN_INTERVAL_MS || 2000); // 2 seconds default
const NO_SEED = process.argv.includes('--no-seed');
const RESEED = process.argv.includes('--reseed');
const ONCE = process.argv.includes('--once');
const ticksArg = process.argv.find((a) => a.startsWith('--ticks='));
const MAX_TICKS = ONCE ? 1 : ticksArg ? Number(ticksArg.split('=')[1]) : 0;

function requestJson(method, pathOrUrl, body = null) {
  return new Promise((resolve, reject) => {
    const url = /^https?:\/\//i.test(pathOrUrl) ? new URL(pathOrUrl) : new URL(pathOrUrl, API_BASE);
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      url,
      {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
        },
        timeout: 8000,
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => {
          raw += c;
        });
        res.on('end', () => {
          let parsed = null;
          try {
            parsed = JSON.parse(raw);
          } catch {
            // ignore non-json
          }
          if (res.statusCode >= 400 || (parsed && parsed.success === false)) {
            return reject(
              new Error((parsed && parsed.error) || `HTTP ${res.statusCode} ${method} ${path}`)
            );
          }
          resolve(parsed);
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error(`Timeout on ${method} ${path}`));
    });
    if (data) req.write(data);
    req.end();
  });
}

function getPlantDayWindow(shifts) {
  const ds = shifts?.[0]?.start ?? 6;
  const start = new Date();
  if (start.getHours() < ds) start.setDate(start.getDate() - 1);
  start.setHours(ds, 0, 0, 0);
  const end = new Date(start.getTime() + 86400000);
  return { start, end };
}

async function seedTodayDatabaseEntries(cfg) {
  const shifts = cfg.shifts || [{ id: 'A', name: 'A', start: 6 }];
  const items = cfg.items || [];
  const rules = cfg.rules || [];
  const primaryRule = rules.find((r) => r.is_primary) || rules[0] || {
    id: 'r1',
    box: 'Box',
    packet: 'Packet',
    n: 10,
    kg: 2.5,
  };

  const { start, end } = getPlantDayWindow(shifts);
  const [existingDocsRes, existingQuickRes] = await Promise.all([
    requestJson('GET', '/api/entries'),
    requestJson('GET', '/api/entries/quick'),
  ]);

  const existingDocsToday = (existingDocsRes.data || []).filter(
    (d) => d.ts0 >= start.getTime() && d.ts0 < end.getTime()
  );
  const existingQuickToday = (existingQuickRes.data || []).filter(
    (e) => e.ts >= start.getTime() && e.ts < end.getTime()
  );

  if (existingDocsToday.length > 0 && !RESEED) {
    console.log(
      `[Seed DB] Found ${existingDocsToday.length} manual entries and ${existingQuickToday.length} quick entries for today (pass --reseed to add fresh sample entries).`
    );
    return;
  }

  const byMeasure = (measure, head) =>
    items.find((i) => !i.is_deleted && i.measure === measure && (!head || i.head === head));

  const friesIt =
    items.find((i) => i.id === 'fries' && !i.is_deleted) || byMeasure('fries', 'Production');
  const potatoProd = byMeasure('potato', 'Consumption') || byMeasure('potato');
  const potatoWaste = items.find((i) => !i.is_deleted && i.measure === 'potato' && i.head === 'Wastage');
  const waterCons = byMeasure('water', 'Consumption') || byMeasure('water');
  const waterWaste = items.find((i) => !i.is_deleted && i.measure === 'water' && i.head === 'Wastage');
  const powerCons = byMeasure('power', 'Consumption') || byMeasure('power');
  const oilCons =
    items.find((i) => i.id === 'oil' && !i.is_deleted) ||
    items.find((i) => !i.is_deleted && i.head === 'Consumption' && /oil/i.test(i.name));

  const entryTs = Math.min(Date.now() - 60000, start.getTime() + 3 * 3600 * 1000);
  const prodLines = [];
  if (friesIt) {
    const qtyMt = 7.85;
    const bKg = qtyMt * 1000;
    const pkts = primaryRule.kg > 0 ? bKg / primaryRule.kg : null;
    prodLines.push({
      item: friesIt.id,
      name: friesIt.name,
      measure: 'fries',
      q: qtyMt,
      u: 'MT',
      b: bKg,
      bu: 'kg',
      cv: {
        rule: primaryRule,
        packet: primaryRule.packet,
        box: primaryRule.box,
        pkts,
        bx: pkts != null ? pkts / primaryRule.n : null,
      },
    });
  }

  const consLines = [];
  if (potatoProd) {
    consLines.push({
      item: potatoProd.id,
      name: potatoProd.name,
      measure: 'potato',
      q: 15.1,
      u: 'MT',
      b: 15100,
      bu: 'kg',
    });
  }
  if (waterCons) {
    consLines.push({
      item: waterCons.id,
      name: waterCons.name,
      measure: 'water',
      q: 28.4,
      u: 'KL',
      b: 28400,
      bu: 'L',
    });
  }
  if (powerCons) {
    consLines.push({
      item: powerCons.id,
      name: powerCons.name,
      measure: 'power',
      q: 1580,
      u: 'kWh',
      b: 1580,
      bu: 'kWh',
    });
  }
  if (oilCons) {
    consLines.push({
      item: oilCons.id,
      name: oilCons.name,
      measure: oilCons.measure,
      q: 420,
      u: 'L',
      b: 420,
      bu: oilCons.measure === 'other' ? 'L' : 'L',
    });
  }

  const wasteLines = [];
  if (potatoWaste) {
    wasteLines.push({
      item: potatoWaste.id,
      name: potatoWaste.name,
      measure: 'potato',
      q: 1.62,
      u: 'MT',
      b: 1620,
      bu: 'kg',
    });
  }
  if (waterWaste) {
    wasteLines.push({
      item: waterWaste.id,
      name: waterWaste.name,
      measure: 'water',
      q: 1.85,
      u: 'KL',
      b: 1850,
      bu: 'L',
    });
  }

  const documents = [];
  if (prodLines.length) documents.push({ type: 'Production', lines: prodLines });
  if (consLines.length) documents.push({ type: 'Consumption', lines: consLines });
  if (wasteLines.length) documents.push({ type: 'Wastage', lines: wasteLines });

  if (documents.length) {
    await requestJson('POST', '/api/entries', {
      ts0: entryTs,
      ref: 'TEST-BATCH-01',
      by: 'Test Generator',
      note: 'Generated test shift data for 3D KPI & Day Report',
      documents,
    });
  }

  const quickSeedRows = [
    { cat: 'Potato', key: 'pot_in', name: 'Potato received at gate', val: 20.0, unit: 'MT' },
    { cat: 'Bags & cartons', key: 'bag_used', name: 'Packing bags used', val: 3140, unit: 'bags' },
    { cat: 'Bags & cartons', key: 'ctn_used', name: 'Cartons used', val: 314, unit: 'nos' },
    { cat: 'Palm oil', key: 'oil_in', name: 'Palm oil received', val: 600, unit: 'L' },
    { cat: 'Flow', key: 'f_stm', name: 'Main steam', val: 3.85, unit: 'MT' },
    { cat: 'Other materials', key: 'mat_fuel', name: 'Boiler fuel (biomass / coal)', val: 950, unit: 'kg' },
    { cat: 'Other materials', key: 'mat_salt', name: 'Salt', val: 65, unit: 'kg' },
    { cat: 'Other materials', key: 'mat_sapp', name: 'SAPP (colour retention)', val: 8.5, unit: 'kg' },
    { cat: 'Temperature', key: 't_oil', name: 'Fryer oil', val: 176.4, unit: '°C' },
    { cat: 'Temperature', key: 't_iqf', name: 'IQF freezer air', val: -34.2, unit: '°C' },
    { cat: 'Vibration', key: 'v_drum', name: 'Destoner & drum washer, drum bearing', val: 2.1, unit: 'mm/s' },
    { cat: 'Analyser', key: 'a_tpm', name: 'Frying oil quality (TPM)', val: 14.5, unit: '%' },
  ];

  if (existingQuickToday.length === 0 || RESEED) {
    for (let i = 0; i < quickSeedRows.length; i += 1) {
      const r = quickSeedRows[i];
      await requestJson('POST', '/api/entries/quick', {
        ts: entryTs + i * 30000,
        ...r,
        by: 'Test Generator',
        note: 'Generated test sample',
      });
    }
  }

  console.log('[Seed DB] Inserted today shift Production/Consumption/Wastage & Quick entries into PostgreSQL.');
}

function buildTelemetryTick(tick, rates = { kwh: 8.5, water: 35, oil: 105 }) {
  const waveA = Math.sin(tick * 0.35);
  const waveB = Math.cos(tick * 0.25);

  const Temperature = +(90.5 + waveA * 3.8).toFixed(2); // DB1,REAL0
  const Pressure = +(14.8 + waveB * 0.7).toFixed(2); // DB1,REAL4
  const MotorStatus = true; // DB1,X8.0

  const throughput = +(4.25 + waveA * 0.18).toFixed(2);
  const stepHours = INTERVAL_MS / 3600000;
  const incrementalSteps = Math.max(0, tick - 1);

  const frozenFriesMt = +(7.85 + incrementalSteps * throughput * stepHours).toFixed(2);
  const yieldPct = +(52.0 + waveA * 0.8).toFixed(1);
  const rawPotatoMt = +(frozenFriesMt / (yieldPct / 100)).toFixed(2);

  const utilities = {
    kwh: +(276 + waveB * 9).toFixed(1),
    steam: +(2.28 + waveA * 0.14).toFixed(2),
    freshWater: +(9.8 + waveB * 0.6).toFixed(1),
    hotWater: +(14.7 + waveA * 0.7).toFixed(1),
    chilledWater: +(19.6 + waveB * 0.9).toFixed(1),
    palmOil: +(49.5 + waveA * 3.2).toFixed(1),
  };

  const totals = {
    friesMadeMt: frozenFriesMt,
    electricityKwh: Math.round(1580 + incrementalSteps * utilities.kwh * stepHours),
    steamMt: +(3.85 + incrementalSteps * utilities.steam * stepHours).toFixed(2),
    waterKl: +(28.4 + incrementalSteps * utilities.freshWater * stepHours).toFixed(2),
    palmOilL: Math.round(420 + incrementalSteps * utilities.palmOil * stepHours),
  };

  const rKwh = Number(rates?.kwh ?? 8.5);
  const rWat = Number(rates?.water ?? 35);
  const rOil = Number(rates?.oil ?? 105);
  const electricityCost = +(totals.electricityKwh * rKwh).toFixed(2);
  const waterCost = +(totals.waterKl * rWat).toFixed(2);
  const palmOilCost = +(totals.palmOilL * 0.91 * rOil).toFixed(2);
  const totalCost = +(electricityCost + waterCost + palmOilCost).toFixed(2);

  return {
    Temperature,
    Pressure,
    MotorStatus,
    ttlMs: Math.max(10000, INTERVAL_MS + 30000),
    production: {
      frozenFriesMt,
      rawPotatoMt,
      yieldPct,
    },
    utilities,
    totals,
    cost: {
      totalCost,
      perMt: frozenFriesMt > 0 ? +(totalCost / frozenFriesMt).toFixed(2) : 0,
      electricityCost,
      waterCost,
      palmOilCost,
    },
    sensors: {
      temperatures: {
        TT_01: +(28.4 + waveA * 1.1).toFixed(2),
        TT_02: +(31.2 + waveB * 0.9).toFixed(2),
        TT_03: +(6.8 + waveB * 0.4).toFixed(2),
        TT_04: +(8.1 + waveA * 0.5).toFixed(2),
        TT_05: Temperature,
        TT_06: +(86.0 + waveB * 1.4).toFixed(2),
        TT_07: +(175.8 + waveA * 1.2).toFixed(2),
        TT_08: +(174.1 + waveB * 1.1).toFixed(2),
      },
      pressures: {
        PT_01: +(3.2 + waveA * 0.2).toFixed(2),
        PT_02: +(3.5 + waveB * 0.2).toFixed(2),
        PT_03: +(2.8 + waveA * 0.15).toFixed(2),
        PT_04: +(6.9 + waveB * 0.25).toFixed(2),
        PT_05: Pressure,
        PT_06: +(12.4 + waveA * 0.5).toFixed(2),
        PT_07: +(8.6 + waveB * 0.4).toFixed(2),
        PT_08: +(4.1 + waveA * 0.2).toFixed(2),
        PT_09: +(5.4 + waveB * 0.3).toFixed(2),
        PT_10: +(6.2 + waveA * 0.3).toFixed(2),
      },
      flows: {
        FT1_SAI: +(utilities.steam * 1000).toFixed(1),
        FT2_SAI: +(utilities.steam * 780).toFixed(1),
        FT3_SAI: utilities.freshWater,
        FT4_SAI: utilities.hotWater,
        FT5_SAI: +(6.2 + waveB * 0.4).toFixed(2),
        FT6_SAI: +(112 + waveA * 6).toFixed(1),
        FT7_SAI: utilities.chilledWater,
        FT8_SAI: +(utilities.palmOil * 0.6 / 1000).toFixed(4),
        FT9_SAI: +(utilities.palmOil * 0.4 / 1000).toFixed(4),
      },
    },
  };
}

async function main() {
  const intervalLabel = INTERVAL_MS >= 60000 ? `${(INTERVAL_MS / 60000).toFixed(1)} min` : `${(INTERVAL_MS / 1000).toFixed(0)}s`;
  console.log(`Sensor Simulator starting (interval=${INTERVAL_MS}ms / ${intervalLabel}) -> Mock PLC ${MOCK_PLC_FEED_URL}`);

  let rates = { kwh: 8.5, water: 35, oil: 105 };
  try {
    const cfgRes = await requestJson('GET', '/api/config');
    if (!NO_SEED) {
      await seedTodayDatabaseEntries(cfgRes.data);
    }
    if (cfgRes.data?.rates) rates = cfgRes.data.rates;
  } catch (err) {
    console.warn(`[Sensor Sim] Backend config/seed skipped (${err.message}); continuing sensor feed to Mock PLC.`);
  }

  let tick = 0;
  let timer = null;

  const pushTick = async () => {
    tick += 1;
    const payload = buildTelemetryTick(tick, rates);
    try {
      await requestJson('POST', MOCK_PLC_FEED_URL, payload);
      console.log(
        `[Sensor -> Mock S7 PLC] tick=${tick} TT_05=${payload.sensors.temperatures.TT_05}°C | TT_07=${payload.sensors.temperatures.TT_07}°C | PT_05=${payload.sensors.pressures.PT_05} bar | FT1=${payload.sensors.flows.FT1_SAI} kg/h | KW=${payload.utilities.kwh} | Fries=${payload.production.frozenFriesMt} MT`
      );
    } catch (err) {
      console.error(
        `[Sensor -> Mock S7 PLC] Failed to send to ${MOCK_PLC_FEED_URL}: ${err.message} (start Mock S7 PLC with "npm run start:sim" or "npm run mock:plc")`
      );
    }
    if (MAX_TICKS > 0 && tick >= MAX_TICKS) {
      clearInterval(timer);
      process.exit(0);
    }
  };

  await pushTick();
  if (MAX_TICKS === 1) return;

  timer = setInterval(pushTick, INTERVAL_MS);

  const cleanup = () => {
    clearInterval(timer);
    console.log('\n[Sensor Sim] Stopped sending sensor feed to Mock S7 PLC.');
    process.exit(0);
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

main().catch((err) => {
  console.error('Data generator failed:', err.message);
  process.exit(1);
});
