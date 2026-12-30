import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const { default: pool } = await import('../config/db.js');

async function run() {
  try {
    console.log('=== PostgreSQL Database Summary (plc_database) ===\n');

    const colRes = await pool.query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'plc_readings'"
    );
    const hasTelemetryCol = colRes.rows.some((r) => r.column_name === 'telemetry');
    const sensorTblRes = await pool.query(
      "SELECT to_regclass('public.plc_sensor_readings') AS tbl"
    );
    const hasSensorReadingsTbl = Boolean(sensorTblRes.rows[0]?.tbl);

    const tables = [
      { name: 'plc_readings', tsCol: 'recorded_at' },
      ...(hasSensorReadingsTbl
        ? [
            { name: 'plc_sensor_readings', tsCol: 'recorded_at' },
            { name: 'plc_sensor_tags', tsCol: 'updated_at' },
          ]
        : []),
      { name: 'plc_events', tsCol: 'recorded_at' },
      { name: 'manual_entries', tsCol: 'created_at' },
      { name: 'quick_entries', tsCol: 'recorded_at' },
      { name: 'items', tsCol: 'updated_at' },
      { name: 'packaging_rules', tsCol: 'updated_at' },
      { name: 'shifts', tsCol: 'updated_at' },
      { name: 'units', tsCol: 'updated_at' },
      { name: 'plant_rates', tsCol: 'updated_at' },
    ];

    const summary = [];
    for (const t of tables) {
      const res = await pool.query(
        `SELECT COUNT(*)::int AS rows, MAX(${t.tsCol}) AS last_updated FROM ${t.name}`
      );
      summary.push({
        table: t.name,
        rows: res.rows[0].rows,
        lastUpdated: res.rows[0].last_updated
          ? new Date(res.rows[0].last_updated).toLocaleString()
          : 'never',
      });
    }
    console.table(summary);

    console.log('\n--- Latest 5 PLC Readings (plc_readings) ---');
    const plcQuery = hasTelemetryCol
      ? 'SELECT id, temperature, pressure, motor_status, recorded_at, telemetry FROM plc_readings ORDER BY id DESC LIMIT 5'
      : 'SELECT id, temperature, pressure, motor_status, recorded_at FROM plc_readings ORDER BY id DESC LIMIT 5';
    const plcRes = await pool.query(plcQuery);
    console.table(
      plcRes.rows.map((r) => ({
        id: r.id,
        temperature: r.temperature,
        pressure: r.pressure,
        motor_status: r.motor_status,
        recorded_at: r.recorded_at,
        friesMT: r.telemetry?.production?.frozenFriesMt ?? '—',
        kW: r.telemetry?.utilities?.kwh ?? '—',
        costPerMT: r.telemetry?.cost?.perMt ?? '—',
        simulated: r.telemetry?.simulated ?? false,
      }))
    );

    if (hasSensorReadingsTbl) {
      console.log('\n--- Latest 5 CSV Sensor Readings (plc_sensor_readings) ---');
      const srRes = await pool.query(
        'SELECT id, tt_05_c, pt_05_bar, ft1_sai, ft3_sai, ft7_sai, kw_active_power, kwh, recorded_at FROM plc_sensor_readings ORDER BY id DESC LIMIT 5'
      );
      if (srRes.rows.length === 0) {
        console.log('(no plc_sensor_readings rows yet)');
      } else {
        console.table(srRes.rows);
      }
    }

    console.log('\n--- Latest 10 Data Entry Documents (manual_entries) ---');
    const manRes = await pool.query(
      'SELECT id, entry_no, entry_type, ts0, ref, entered_by, lines FROM manual_entries ORDER BY created_at DESC LIMIT 10'
    );
    if (manRes.rows.length === 0) {
      console.log('(no manual entries found)');
    } else {
      for (const r of manRes.rows) {
        const lineSummary = (r.lines || [])
          .map((l) => `${l.name || l.item}: ${l.q} ${l.u} (base ${l.b} ${l.bu})`)
          .join(' | ');
        console.log(
          `${r.entry_no} [${r.entry_type}] @ ${new Date(r.ts0).toLocaleString()} | by=${r.entered_by} | ${lineSummary}`
        );
      }
    }

    console.log('\n--- Latest 10 Quick Entries (quick_entries) ---');
    const qRes = await pool.query(
      'SELECT entry_no, category, item_name, value, unit, recorded_at, entered_by FROM quick_entries ORDER BY recorded_at DESC LIMIT 10'
    );
    console.table(qRes.rows);

    console.log('\n--- Plant Rates (plant_rates) & Shifts (shifts) ---');
    const rRes = await pool.query('SELECT key, label, rate, unit FROM plant_rates ORDER BY key');
    console.table(rRes.rows);
  } finally {
    await pool.end();
  }
}

run().catch((err) => {
  console.error('DB check failed:', err.message);
  process.exit(1);
});
