import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import http from 'node:http';
import env from '../config/env.js';
import pool from '../config/db.js';

const MOCK_HOST = '127.0.0.1';
const MOCK_PORT = 1112;
const MOCK_HTTP_PORT = 1113;
const TEST_BACKEND_PORT = 5056;
const KEEP_DATA = process.argv.includes('--keep-data');

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function requestJson(port, method, path, body = null) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => {
          raw += c;
        });
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, json: JSON.parse(raw) });
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

function getJson(port, path) {
  return requestJson(port, 'GET', path);
}

async function run() {
  const testStartTime = new Date();
  console.log(`1. Starting Mock Siemens S7 PLC on ${MOCK_HOST}:${MOCK_PORT} (sensor HTTP :${MOCK_HTTP_PORT})`);
  const mockProc = spawn(
    process.execPath,
    ['scripts/mock-plc-server.js'],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        MOCK_PLC_HOST: MOCK_HOST,
        MOCK_PLC_PORT: String(MOCK_PORT),
        MOCK_PLC_HTTP_PORT: String(MOCK_HTTP_PORT),
        MOCK_PLC_STEP_MS: '500',
        MOCK_PLC_ALWAYS_ON: '1',
        MOCK_PLC_QUIET: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  let backendProc = null;
  try {
    await sleep(800);

    // Feed sensor data directly into Mock S7 PLC before/during backend nodes7 polling
    const sensorTick1 = {
      Temperature: 92.4,
      Pressure: 15.1,
      MotorStatus: true,
      ttlMs: 25000,
      throughput: 4.32,
      production: { frozenFriesMt: 7.85, rawPotatoMt: 15.1, yieldPct: 52.0 },
      utilities: { kwh: 279, steam: 2.31, freshWater: 9.9, hotWater: 14.8, chilledWater: 19.7, palmOil: 50.2 },
      totals: { friesMadeMt: 7.85, electricityKwh: 1580, steamMt: 3.85, waterKl: 28.4, palmOilL: 420 },
      cost: { totalCost: 54543.5, perMt: 6948.22, electricityCost: 13430, waterCost: 994, palmOilCost: 40119.5 },
      loops: { dry: 86.2, fry: 176.1, chw: 6.9, iqf: -34.1 },
      quality: { moisture: 68.7, oilUptake: 4.6, color: 'USDA 00', defects: 1.5 },
      power: { totalKw: 279, powerFactor: 0.94 },
      machineHealth: { vibrationMmS: 2.1, bearingTempC: 46.5 },
    };
    const feed1Res = await requestJson(MOCK_HTTP_PORT, 'POST', '/sensor-feed', sensorTick1);
    assert.equal(feed1Res.status, 200);
    assert.equal(feed1Res.json.db1.Temperature, 92.4);

    console.log('2. Starting isolated plc-backend polling Mock S7 PLC on port ' + TEST_BACKEND_PORT);
    backendProc = spawn(process.execPath, ['server.js'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: String(TEST_BACKEND_PORT),
        PLC_IP: MOCK_HOST,
        PLC_PORT: String(MOCK_PORT),
        PLC_TAG_SOURCE: 'sensors',
        MOCK_PLC_STATE_URL: `http://${MOCK_HOST}:${MOCK_HTTP_PORT}/sensor-state`,
        PLC_POLL_INTERVAL_MS: '500',
        DB_LOG_INTERVAL_MS: '1000',
        DB_LOG_ON_CHANGE_ONLY: 'false',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let liveSamples = [];
    let fedSecondTick = false;
    for (let attempt = 0; attempt < 16; attempt++) {
      await sleep(600);
      try {
        const res = await getJson(TEST_BACKEND_PORT, '/api/plc/live');
        if (res.status === 200 && res.json?.data) {
          liveSamples.push(res.json.data);
          if (!fedSecondTick) {
            fedSecondTick = true;
            await requestJson(MOCK_HTTP_PORT, 'POST', '/sensor-feed', {
              ...sensorTick1,
              Temperature: 88.8,
              Pressure: 14.2,
              production: { frozenFriesMt: 8.1, rawPotatoMt: 15.5, yieldPct: 52.3 },
            });
          }
          if (liveSamples.length >= 4 && liveSamples.some((s) => Math.abs(s.Temperature - 88.8) < 0.05)) {
            break;
          }
        }
      } catch {
        // server still booting
      }
    }

    assert.ok(liveSamples.length >= 3, 'Expected at least 3 live PLC samples from mock S7 server');
    const first = liveSamples[0];
    const last = liveSamples[liveSamples.length - 1];
    console.log('3. Sensor -> Mock PLC -> nodes7 samples captured:', liveSamples.map((s) => ({
      seq: s.sequence,
      T: +Number(s.Temperature).toFixed(2),
      P: +Number(s.Pressure).toFixed(2),
      M: s.MotorStatus,
      fries: s.production?.frozenFriesMt,
    })));

    assert.ok(
      last.sequence > first.sequence,
      `Expected PLC sequence to increment (${first.sequence} -> ${last.sequence})`
    );
    assert.ok(
      liveSamples.some((s) => Math.abs(s.Temperature - 92.4) < 0.05) &&
        liveSamples.some((s) => Math.abs(s.Temperature - 88.8) < 0.05),
      'Expected nodes7 backend reads to reflect both sensor-fed Mock PLC values (92.4 -> 88.8)'
    );
    assert.equal(last.simulated, true);
    assert.equal(last.utilities.kwh, 279);
    assert.equal(last.totals.electricityKwh, 1580);
    assert.equal(last.cost.perMt, 6948.22);

    const statusRes = await getJson(TEST_BACKEND_PORT, '/api/plc/status');
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.json.data.plc.connected, true);
    assert.equal(statusRes.json.data.database.connected, true);

    await sleep(1100); // Wait one DB_LOG_INTERVAL_MS cycle so at least 1 polled reading persists
    const histRes = await getJson(TEST_BACKEND_PORT, '/api/plc/history?limit=10');
    assert.equal(histRes.status, 200);
    const recentDbRows = (histRes.json.data || []).filter(
      (r) => new Date(r.recorded_at) >= testStartTime
    );
    console.log('4. PostgreSQL plc_readings rows stored from Mock S7 PLC:', recentDbRows.length);
    assert.ok(recentDbRows.length >= 1, 'Expected at least 1 PLC-polled row stored in plc_readings');
    assert.equal(recentDbRows[0].telemetry?.utilities?.kwh, 279, 'Expected full telemetry JSONB stored in plc_readings');
    assert.equal(recentDbRows[0].telemetry?.cost?.perMt, 6948.22, 'Expected cost telemetry stored in plc_readings');

    const tagsRes = await getJson(TEST_BACKEND_PORT, '/api/plc/sensors/tags');
    assert.equal(tagsRes.status, 200);
    assert.equal(tagsRes.json.data?.length, 175, 'Expected all 175 CSV sensor tags registered in plc_sensor_tags');

    const sensorsLiveRes = await getJson(TEST_BACKEND_PORT, '/api/plc/sensors/live');
    assert.equal(sensorsLiveRes.status, 200);
    assert.ok(sensorsLiveRes.json.data?.scaled?.tt_05_c != null, 'Expected scaled TT_05 temperature in /api/plc/sensors/live');
    assert.ok(sensorsLiveRes.json.data?.scaled?.pt_05_bar != null, 'Expected scaled PT_05 pressure in /api/plc/sensors/live');
    assert.ok(sensorsLiveRes.json.data?.values?.ft1_sai != null, 'Expected FT1_SAI flow in /api/plc/sensors/live');
    assert.ok(sensorsLiveRes.json.data?.values?.kw_active_power != null, 'Expected PAC3200 KW in /api/plc/sensors/live');

    const sensorsHistRes = await getJson(TEST_BACKEND_PORT, '/api/plc/sensors/history?limit=10');
    assert.equal(sensorsHistRes.status, 200);
    const recentSensorRows = (sensorsHistRes.json.data || []).filter(
      (r) => new Date(r.recorded_at) >= testStartTime
    );
    console.log('4b. PostgreSQL plc_sensor_readings rows stored from CSV S7 tags:', recentSensorRows.length);
    assert.ok(recentSensorRows.length >= 1, 'Expected at least 1 CSV sensor row stored in plc_sensor_readings');
    assert.ok(recentSensorRows[0].tt_05_c != null, 'Expected tt_05_c column populated in plc_sensor_readings');
    assert.ok(recentSensorRows[0].kw_active_power != null, 'Expected kw_active_power column populated in plc_sensor_readings');

    const scalePutRes = await requestJson(TEST_BACKEND_PORT, 'PUT', '/api/plc/sensors/scales', {
      tag: 'TT_01',
      minScale: 5,
      maxScale: 120,
    });
    assert.equal(scalePutRes.status, 200);
    assert.equal(scalePutRes.json.data?.TT_01?.minScale, 5);
    assert.equal(scalePutRes.json.data?.TT_01?.maxScale, 120);
    const scaleGetRes = await getJson(TEST_BACKEND_PORT, '/api/plc/sensors/scales');
    assert.equal(scaleGetRes.status, 200);
    assert.equal(scaleGetRes.json.data?.TT_01?.maxScale, 120);
    await requestJson(TEST_BACKEND_PORT, 'DELETE', '/api/plc/sensors/scales/TT_01');

    const reportRes = await getJson(TEST_BACKEND_PORT, '/api/reports/day');
    assert.equal(reportRes.status, 200);
    assert.ok(reportRes.json.data.plcSummary.sampleCount >= 1);

    const sioOk = await new Promise((resolve) => {
      http
        .get(`http://127.0.0.1:${TEST_BACKEND_PORT}/socket.io/?EIO=4&transport=polling`, (res) => {
          res.resume();
          resolve(res.statusCode === 200);
        })
        .on('error', () => resolve(false));
    });
    assert.equal(sioOk, true, 'Expected Socket.IO handshake endpoint to return 200');
    console.log('5. Socket.IO handshake & frontend Day Report verified.');

    // Clean up only the synthetic rows inserted during this test unless --keep-data
    if (!KEEP_DATA) {
      const delRes = await pool.query(
        'DELETE FROM plc_readings WHERE recorded_at >= $1 AND temperature >= 60',
        [testStartTime]
      );
      const delSensorRes = await pool.query(
        'DELETE FROM plc_sensor_readings WHERE recorded_at >= $1',
        [testStartTime]
      );
      await pool.query(
        "DELETE FROM plc_events WHERE recorded_at >= $1 AND message LIKE '%127.0.0.1%'",
        [testStartTime]
      );
      console.log(`6. Cleaned up ${delRes.rowCount} plc_readings & ${delSensorRes.rowCount} plc_sensor_readings test rows (pass --keep-data to retain).`);
    } else {
      console.log('6. Retained synthetic test rows in PostgreSQL (--keep-data).');
    }

    console.log('ALL SENSOR -> MOCK PLC -> DB -> FRONTEND TESTS PASSED!');
  } finally {
    if (backendProc) backendProc.kill('SIGTERM');
    mockProc.kill('SIGTERM');
    await pool.end().catch(() => {});
  }
}

run().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
