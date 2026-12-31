import pool from "../config/db.js";
import { getDbMappedVariables } from "../config/plcVariables.js";

const TABLE_NAME = "plc_readings";

/**
 * Inserts a validated PLC reading into `plc_readings` using parameterized SQL.
 */
export const insertReading = async (reading) => {
    const mappedVars = getDbMappedVariables();
    if (mappedVars.length === 0) {
        throw new Error("No database-mapped PLC variables configured");
    }

    const extraKeys = [
        "throughput",
        "production",
        "utilities",
        "totals",
        "cost",
        "loops",
        "quality",
        "power",
        "machineHealth",
        "simulated"
    ];
    const extraPayload = {};
    for (const key of extraKeys) {
        if (reading.data?.[key] !== undefined) {
            extraPayload[key] = reading.data[key];
        }
    }
    const hasExtras = Object.keys(extraPayload).length > 0;

    const columns = mappedVars.map((item) => item.dbColumn);
    columns.push("telemetry", "recorded_at");

    const placeholders = columns.map((col, idx) =>
        col === "telemetry" ? `$${idx + 1}::jsonb` : `$${idx + 1}`
    );
    const params = mappedVars.map((item) => reading.data[item.tag]);
    params.push(hasExtras ? JSON.stringify(extraPayload) : null, reading.timestamp);

    const query = `
        INSERT INTO ${TABLE_NAME} (${columns.join(", ")})
        VALUES (${placeholders.join(", ")})
        RETURNING id, ${columns.join(", ")}
    `;

    const result = await pool.query(query, params);
    return result.rows[0];
};

const buildFilterClause = ({ from, to, motorStatus }) => {
    const conditions = [];
    const params = [];

    if (from) {
        params.push(from);
        conditions.push(`recorded_at >= $${params.length}`);
    }
    if (to) {
        params.push(to);
        conditions.push(`recorded_at <= $${params.length}`);
    }
    if (typeof motorStatus === "boolean") {
        params.push(motorStatus);
        conditions.push(`motor_status = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    return { whereClause, params };
};

/**
 * Fetches paginated historical PLC readings from PostgreSQL.
 */
export const getHistoricalReadings = async ({
    limit = 100,
    offset = 0,
    from = null,
    to = null,
    order = "DESC",
    motorStatus = null
}) => {
    const mappedColumns = getDbMappedVariables().map((item) => item.dbColumn);
    const selectColumns = ["id", ...mappedColumns, "telemetry", "recorded_at"].join(", ");
    const sortDirection = order.toUpperCase() === "ASC" ? "ASC" : "DESC";

    const { whereClause, params } = buildFilterClause({ from, to, motorStatus });

    const countQuery = `SELECT COUNT(*)::int AS total FROM ${TABLE_NAME} ${whereClause}`;
    const countResult = await pool.query(countQuery, params);
    const total = countResult.rows[0]?.total ?? 0;

    const dataParams = [...params, limit, offset];
    const limitParamIdx = params.length + 1;
    const offsetParamIdx = params.length + 2;

    const dataQuery = `
        SELECT ${selectColumns}
        FROM ${TABLE_NAME}
        ${whereClause}
        ORDER BY recorded_at ${sortDirection}, id ${sortDirection}
        LIMIT $${limitParamIdx} OFFSET $${offsetParamIdx}
    `;

    const dataResult = await pool.query(dataQuery, dataParams);

    return {
        rows: dataResult.rows,
        total,
        limit,
        offset
    };
};

/**
 * Computes aggregate statistics across stored PLC readings.
 */
export const getReadingStatistics = async ({ from = null, to = null } = {}) => {
    const { whereClause, params } = buildFilterClause({ from, to, motorStatus: null });
    const mappedVars = getDbMappedVariables();

    const numericAggSelects = mappedVars
        .filter((v) => v.type === "number")
        .map(
            (v) => `
            MIN(${v.dbColumn}) AS "${v.dbColumn}_min",
            MAX(${v.dbColumn}) AS "${v.dbColumn}_max",
            AVG(${v.dbColumn})::double precision AS "${v.dbColumn}_avg"`
        )
        .join(",\n");

    const statsQuery = `
        SELECT
            COUNT(*)::int AS total_readings,
            MIN(recorded_at) AS first_reading_at,
            MAX(recorded_at) AS last_reading_at,
            COUNT(*) FILTER (WHERE motor_status = true)::int AS motor_on_count,
            COUNT(*) FILTER (WHERE motor_status = false)::int AS motor_off_count
            ${numericAggSelects ? `, ${numericAggSelects}` : ""}
        FROM ${TABLE_NAME}
        ${whereClause}
    `;

    const latestQuery = `
        SELECT id, ${mappedVars.map((v) => v.dbColumn).join(", ")}, recorded_at
        FROM ${TABLE_NAME}
        ${whereClause}
        ORDER BY recorded_at DESC, id DESC
        LIMIT 1
    `;

    const [statsRes, latestRes] = await Promise.all([
        pool.query(statsQuery, params),
        pool.query(latestQuery, params)
    ]);

    const row = statsRes.rows[0] || {};
    const latest = latestRes.rows[0] || null;
    const total = row.total_readings || 0;
    const motorOnCount = row.motor_on_count || 0;
    const motorOffCount = row.motor_off_count || 0;

    const metrics = {};
    for (const v of mappedVars) {
        if (v.type === "number") {
            const avgRaw = row[`${v.dbColumn}_avg`];
            metrics[v.tag] = {
                column: v.dbColumn,
                unit: v.unit,
                min: row[`${v.dbColumn}_min`] ?? null,
                max: row[`${v.dbColumn}_max`] ?? null,
                avg: avgRaw !== null && avgRaw !== undefined ? Number(avgRaw.toFixed(3)) : null,
                latest: latest ? latest[v.dbColumn] : null
            };
        }
    }

    return {
        totalReadings: total,
        firstReadingAt: row.first_reading_at || null,
        lastReadingAt: row.last_reading_at || null,
        metrics,
        motorStatus: {
            onCount: motorOnCount,
            offCount: motorOffCount,
            onPercentage: total > 0 ? Number(((motorOnCount / total) * 100).toFixed(2)) : 0,
            latest: latest ? latest.motor_status : null
        },
        latestStoredRecord: latest
    };
};

/**
 * Records a PLC/system event in `plc_events` for persistent Day Report audit trails.
 */
export const insertPlcEvent = async ({ eventType, severity = "info", message, details = null }) => {
    const res = await pool.query(
        `INSERT INTO plc_events (event_type, severity, message, details)
         VALUES ($1, $2, $3, $4::jsonb)
         RETURNING id, event_type, severity, message, details, recorded_at`,
        [eventType, severity, message, details ? JSON.stringify(details) : null]
    );
    return res.rows[0];
};

export const getRecentPlcEvents = async ({ limit = 50 } = {}) => {
    const res = await pool.query(
        `SELECT id, event_type, severity, message, details, recorded_at
         FROM plc_events
         ORDER BY recorded_at DESC, id DESC
         LIMIT $1`,
        [limit]
    );
    return res.rows;
};

/* ---------- CSV MULTI-SENSOR READINGS (`plc_sensor_readings`) ---------- */

export const insertSensorReading = async (sensorSnapshot, recordedAt = new Date()) => {
    const v = sensorSnapshot?.values || {};
    const s = sensorSnapshot?.scaled || {};
    const faults = sensorSnapshot?.faults || {};
    const scaling = sensorSnapshot?.scaling || {};
    const badTags = sensorSnapshot?.summary?.badTags || [];

    const kwhVal =
        typeof v.kwh === "number" && Number.isFinite(v.kwh) ? Math.round(v.kwh) : null;

    const res = await pool.query(
        `INSERT INTO plc_sensor_readings (
            recorded_at,
            tt_01_c, tt_02_c, tt_03_c, tt_04_c, tt_05_c, tt_06_c, tt_07_c, tt_08_c,
            pt_01_bar, pt_02_bar, pt_03_bar, pt_04_bar, pt_05_bar,
            pt_06_bar, pt_07_bar, pt_08_bar, pt_09_bar, pt_10_bar,
            ft1_sai, ft2_sai, ft3_sai, ft4_sai, ft5_sai, ft6_sai, ft7_sai, ft8_sai, ft9_sai,
            ft_01_total, ft_02_total, ft_03_total, ft_04_total, ft_05_total,
            ft_06_total, ft_07_total, ft_08_total, ft_09_total,
            voltage_1_pn, voltage_2_pn, voltage_3_pn,
            voltage_l1_l2, voltage_l2_l3, voltage_l3_l1,
            current_1, current_2, current_3,
            frequency_hz, kva, kw_active_power, reactive_power, total_power_factor, kw, kwh,
            sp_pid1, sp_pid2, pid_1, pid_2, pid1_out, pid2_out,
            faults, scaling, raw_tags, bad_tags
        ) VALUES (
            $1,
            $2, $3, $4, $5, $6, $7, $8, $9,
            $10, $11, $12, $13, $14,
            $15, $16, $17, $18, $19,
            $20, $21, $22, $23, $24, $25, $26, $27, $28,
            $29, $30, $31, $32, $33,
            $34, $35, $36, $37,
            $38, $39, $40,
            $41, $42, $43,
            $44, $45, $46,
            $47, $48, $49, $50, $51, $52, $53,
            $54, $55, $56, $57, $58, $59,
            $60::jsonb, $61::jsonb, $62::jsonb, $63::jsonb
        )
        RETURNING id, recorded_at`,
        [
            recordedAt,
            s.tt_01_c ?? null, s.tt_02_c ?? null, s.tt_03_c ?? null, s.tt_04_c ?? null,
            s.tt_05_c ?? null, s.tt_06_c ?? null, s.tt_07_c ?? null, s.tt_08_c ?? null,
            s.pt_01_bar ?? null, s.pt_02_bar ?? null, s.pt_03_bar ?? null, s.pt_04_bar ?? null, s.pt_05_bar ?? null,
            s.pt_06_bar ?? null, s.pt_07_bar ?? null, s.pt_08_bar ?? null, s.pt_09_bar ?? null, s.pt_10_bar ?? null,
            v.ft1_sai ?? null, v.ft2_sai ?? null, v.ft3_sai ?? null, v.ft4_sai ?? null, v.ft5_sai ?? null,
            v.ft6_sai ?? null, v.ft7_sai ?? null, v.ft8_sai ?? null, v.ft9_sai ?? null,
            v.ft_01_total ?? null, v.ft_02_total ?? null, v.ft_03_total ?? null, v.ft_04_total ?? null, v.ft_05_total ?? null,
            v.ft_06_total ?? null, v.ft_07_total ?? null, v.ft_08_total ?? null, v.ft_09_total ?? null,
            v.voltage_1_p_n ?? null, v.voltage_2_p_n ?? null, v.voltage_3_p_n ?? null,
            v.voltage_p_p ?? null, v.voltage_p2_p2 ?? null, v.voltage_p3_p3 ?? null,
            v.current_1 ?? null, v.current_2 ?? null, v.current_3 ?? null,
            v.frequncy_pac3200 ?? null, v.kva ?? null, v.kw_active_power ?? null, v.reactive_power ?? null,
            v.total_power_factor ?? null, v.kw ?? null, kwhVal,
            v.sp_pid1 ?? null, v.sp_pid2 ?? null, v.pid_1 ?? null, v.pid_2 ?? null, v.pid_1_1 ?? null, v.pid_2_2 ?? null,
            JSON.stringify(faults),
            JSON.stringify(scaling),
            JSON.stringify(v),
            JSON.stringify(badTags)
        ]
    );
    return res.rows[0];
};

export const getSensorTagsCatalog = async () => {
    const res = await pool.query(
        `SELECT tag_name, tag_key, s7_address, tia_address, data_type, category, unit, instrument, description, hmi_logged
         FROM plc_sensor_tags
         ORDER BY category ASC, tag_name ASC`
    );
    return res.rows;
};

export const getHistoricalSensorReadings = async ({
    limit = 100,
    offset = 0,
    from = null,
    to = null,
    order = "DESC"
} = {}) => {
    const conds = [];
    const params = [];
    if (from) {
        params.push(from);
        conds.push(`recorded_at >= $${params.length}`);
    }
    if (to) {
        params.push(to);
        conds.push(`recorded_at <= $${params.length}`);
    }
    const whereClause = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
    const sortDirection = String(order).toUpperCase() === "ASC" ? "ASC" : "DESC";

    const countRes = await pool.query(
        `SELECT COUNT(*)::int AS total FROM plc_sensor_readings ${whereClause}`,
        params
    );
    const total = countRes.rows[0]?.total ?? 0;

    const dataParams = [...params, limit, offset];
    const dataRes = await pool.query(
        `SELECT * FROM plc_sensor_readings ${whereClause}
         ORDER BY recorded_at ${sortDirection}, id ${sortDirection}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        dataParams
    );

    return { rows: dataRes.rows, total, limit, offset };
};

export const getSensorScaleOverrides = async () => {
    const res = await pool.query(
        `SELECT sensor_tag, min_scale, max_scale, updated_at
         FROM plc_sensor_scales
         ORDER BY sensor_tag ASC`
    );
    const out = {};
    for (const r of res.rows) {
        out[r.sensor_tag] = {
            minScale: r.min_scale !== null && r.min_scale !== undefined ? Number(r.min_scale) : null,
            maxScale: r.max_scale !== null && r.max_scale !== undefined ? Number(r.max_scale) : null,
            updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : null
        };
    }
    return out;
};

export const upsertSensorScaleOverride = async ({ tag, minScale = null, maxScale = null }) => {
    await pool.query(
        `INSERT INTO plc_sensor_scales (sensor_tag, min_scale, max_scale, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (sensor_tag) DO UPDATE SET
             min_scale = EXCLUDED.min_scale,
             max_scale = EXCLUDED.max_scale,
             updated_at = NOW()`,
        [tag, minScale, maxScale]
    );
    return getSensorScaleOverrides();
};

export const deleteSensorScaleOverride = async (tag) => {
    await pool.query("DELETE FROM plc_sensor_scales WHERE sensor_tag = $1", [tag]);
    return getSensorScaleOverrides();
};
