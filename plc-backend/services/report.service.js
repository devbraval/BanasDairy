import pool from "../config/db.js";
import { listRates, listRules, listShifts } from "./masterData.service.js";
import { listManualEntries, listQuickEntries } from "./entries.service.js";
import { getDynamicTagSummary } from "./readingStorage.service.js";

const shiftOfHour = (hour, shifts) => {
    const dayStart = shifts[0]?.start ?? 6;
    const off = (h) => (h - dayStart + 24) % 24;
    let id = shifts[0]?.id || "A";
    for (const s of shifts) {
        if (off(s.start) <= off(hour)) {
            id = s.id;
        }
    }
    return id;
};

const postTimestamp = (tsMs, dayStart) => {
    const d = new Date(tsMs);
    const late = d.getHours() < dayStart;
    return late
        ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), dayStart).getTime()
        : tsMs;
};

/**
 * Builds the Day Report payload strictly from PostgreSQL records (`plc_readings`,
 * `manual_entries`, `quick_entries`, `plc_events`, `shifts`, `packaging_rules`, `plant_rates`).
 */
export const getDayReport = async ({ from, to, shift = "" }) => {
    const [shifts, rules, ratesList, manualEntriesAll, quickEntriesAll, dynamicSensorSummary] = await Promise.all([
        listShifts(),
        listRules(),
        listRates(),
        listManualEntries(),
        listQuickEntries(),
        getDynamicTagSummary({ from, to })
    ]);

    const dayStart = shifts[0]?.start ?? 6;
    const rates = Object.fromEntries(ratesList.map((r) => [r.key, r.rate]));
    const primaryRule = rules.find((r) => r.is_primary) || rules[0];

    // Hourly PLC reading aggregates directly from PostgreSQL `plc_readings`
    const hourlyPlcRes = await pool.query(
        `SELECT
            date_trunc('hour', recorded_at) AS bucket,
            COUNT(*)::int AS sample_count,
            MIN(temperature)::double precision AS temp_min,
            AVG(temperature)::double precision AS temp_avg,
            MAX(temperature)::double precision AS temp_max,
            (ARRAY_AGG(temperature ORDER BY recorded_at DESC, id DESC))[1]::double precision AS temp_last,
            MIN(pressure)::double precision AS press_min,
            AVG(pressure)::double precision AS press_avg,
            MAX(pressure)::double precision AS press_max,
            (ARRAY_AGG(pressure ORDER BY recorded_at DESC, id DESC))[1]::double precision AS press_last,
            COUNT(*) FILTER (WHERE motor_status = true)::int AS motor_on_count,
            COUNT(*) FILTER (WHERE motor_status = false)::int AS motor_off_count,
            (ARRAY_AGG(motor_status ORDER BY recorded_at DESC, id DESC))[1] AS motor_last
         FROM plc_readings
         WHERE recorded_at >= $1 AND recorded_at < $2
         GROUP BY 1
         ORDER BY 1 ASC`,
        [from, to]
    );

    const plcEventsRes = await pool.query(
        `SELECT id, event_type, severity, message, details, recorded_at
         FROM plc_events
         WHERE recorded_at >= $1 AND recorded_at < $2
         ORDER BY recorded_at ASC, id ASC`,
        [from, to]
    );

    const plcSummaryRes = await pool.query(
        `SELECT
            COUNT(*)::int AS sample_count,
            MIN(temperature)::double precision AS temp_min,
            AVG(temperature)::double precision AS temp_avg,
            MAX(temperature)::double precision AS temp_max,
            (ARRAY_AGG(temperature ORDER BY recorded_at DESC, id DESC))[1]::double precision AS temp_last,
            MIN(pressure)::double precision AS press_min,
            AVG(pressure)::double precision AS press_avg,
            MAX(pressure)::double precision AS press_max,
            (ARRAY_AGG(pressure ORDER BY recorded_at DESC, id DESC))[1]::double precision AS press_last,
            COUNT(*) FILTER (WHERE motor_status = true)::int AS motor_on_count,
            COUNT(*) FILTER (WHERE motor_status = false)::int AS motor_off_count,
            (ARRAY_AGG(motor_status ORDER BY recorded_at DESC, id DESC))[1] AS motor_last
         FROM plc_readings
         WHERE recorded_at >= $1 AND recorded_at < $2`,
        [from, to]
    );

    const fromMs = from.getTime();
    const toMs = to.getTime();

    const filteredManual = manualEntriesAll.filter((d) => {
        const p = postTimestamp(d.ts0, dayStart);
        if (p < fromMs || p >= toMs) return false;
        if (shift && shiftOfHour(new Date(p).getHours(), shifts) !== shift) return false;
        return true;
    });

    const filteredQuick = quickEntriesAll.filter((e) => {
        const p = postTimestamp(e.ts, dayStart);
        if (p < fromMs || p >= toMs) return false;
        if (shift && shiftOfHour(new Date(p).getHours(), shifts) !== shift) return false;
        return true;
    });

    const filteredEvents = plcEventsRes.rows.filter((ev) => {
        const hr = new Date(ev.recorded_at).getHours();
        return !shift || shiftOfHour(hr, shifts) === shift;
    });

    const hourlyPlcBuckets = hourlyPlcRes.rows
        .filter((row) => {
            if (!shift) return true;
            const hr = new Date(row.bucket).getHours();
            return shiftOfHour(hr, shifts) === shift;
        })
        .map((row) => ({
            bucket: new Date(row.bucket).toISOString(),
            sampleCount: row.sample_count,
            temperature: {
                min: row.temp_min,
                avg: row.temp_avg,
                max: row.temp_max,
                last: row.temp_last
            },
            pressure: {
                min: row.press_min,
                avg: row.press_avg,
                max: row.press_max,
                last: row.press_last
            },
            motor: {
                onCount: row.motor_on_count,
                offCount: row.motor_off_count,
                dutyRatio: row.sample_count > 0 ? row.motor_on_count / row.sample_count : 0,
                last: row.motor_last
            }
        }));

    // Build real transactions from DB records (manual_entries + quick_entries + plc_events)
    const transactions = [];
    for (const d of filteredManual) {
        const p = postTimestamp(d.ts0, dayStart);
        const dt = new Date(p);
        const sh = shiftOfHour(dt.getHours(), shifts);
        for (const l of d.lines) {
            let rate = null;
            let amt = null;
            if (d.type === "Consumption") {
                if (l.measure === "power" && l.b != null && rates.kwh != null) {
                    rate = rates.kwh;
                    amt = l.b * rates.kwh;
                } else if (l.measure === "water" && l.b != null && rates.water != null) {
                    rate = rates.water;
                    amt = (l.b / 1000) * rates.water;
                } else if (l.item === "oil" && l.b != null && rates.oil != null) {
                    rate = rates.oil;
                    amt = l.b * 0.91 * rates.oil;
                }
            }
            transactions.push({
                no: d.no,
                ts: p,
                shift: sh,
                type: d.type,
                item: `${l.name}${d.note ? ` — ${d.note}` : ""}`,
                qty: l.q,
                unit: l.u + (l.h ? ` × ${l.h} h` : ""),
                rate,
                amt,
                ref: d.ref || d.no,
                by: d.by || "—"
            });
        }
    }

    for (const q of filteredQuick) {
        const p = postTimestamp(q.ts, dayStart);
        const dt = new Date(p);
        const sh = shiftOfHour(dt.getHours(), shifts);
        transactions.push({
            no: q.no,
            ts: p,
            shift: sh,
            type: "Quick entry",
            item: `${q.name}${q.note ? ` — ${q.note}` : ""}`,
            qty: q.val,
            unit: q.unit,
            rate: null,
            amt: null,
            ref: q.cat,
            by: q.by || "—"
        });
    }

    for (const ev of filteredEvents) {
        const ts = new Date(ev.recorded_at).getTime();
        const sh = shiftOfHour(new Date(ts).getHours(), shifts);
        transactions.push({
            no: `PLC-${ev.id}`,
            ts,
            shift: sh,
            type: "PLC event",
            item: ev.message,
            qty: null,
            unit: "",
            rate: null,
            amt: null,
            ref: ev.event_type,
            by: "PLC backend"
        });
    }

    transactions.sort((a, b) => b.ts - a.ts);

    const plcRow = plcSummaryRes.rows[0] || {};
    return {
        period: {
            from: from.toISOString(),
            to: to.toISOString(),
            shift: shift || null
        },
        rates,
        primaryRule,
        shifts,
        plcSummary: {
            sampleCount: plcRow.sample_count || 0,
            temperature: {
                min: plcRow.temp_min ?? null,
                avg: plcRow.temp_avg ?? null,
                max: plcRow.temp_max ?? null,
                last: plcRow.temp_last ?? null
            },
            pressure: {
                min: plcRow.press_min ?? null,
                avg: plcRow.press_avg ?? null,
                max: plcRow.press_max ?? null,
                last: plcRow.press_last ?? null
            },
            motor: {
                onCount: plcRow.motor_on_count || 0,
                offCount: plcRow.motor_off_count || 0,
                dutyRatio:
                    plcRow.sample_count > 0
                        ? (plcRow.motor_on_count || 0) / plcRow.sample_count
                        : null,
                last: plcRow.motor_last ?? null
            }
        },
        hourlyPlcBuckets,
        manualEntries: filteredManual,
        quickEntries: filteredQuick,
        allQuickEntries: quickEntriesAll,
        plcEvents: filteredEvents,
        dynamicSensorSummary,
        transactions
    };
};
