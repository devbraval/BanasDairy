import pool from "./db.js";
import { CSV_SENSOR_TAGS, enrichCatalogTag } from "./csvTagLoader.js";

const BUILTIN_UNITS = [
    ["mass", "kg", 1],
    ["mass", "g", 0.001],
    ["mass", "mg", 1e-6],
    ["mass", "quintal", 100],
    ["mass", "MT (tonne)", 1000],
    ["mass", "lb", 0.45359237],
    ["mass", "oz", 0.028349523125],
    ["mass", "US ton", 907.18474],
    ["mass", "UK ton", 1016.0469088],
    ["volume", "L", 1],
    ["volume", "mL", 0.001],
    ["volume", "cm³", 0.001],
    ["volume", "KL (m³)", 1000],
    ["volume", "ML (million L)", 1e6],
    ["volume", "US gallon", 3.785411784],
    ["volume", "UK gallon", 4.54609],
    ["volume", "US quart", 0.946352946],
    ["volume", "US pint", 0.473176473],
    ["volume", "Cubic foot", 28.316846592],
    ["energy", "kWh", 1],
    ["energy", "Wh", 0.001],
    ["energy", "MWh", 1000],
    ["energy", "GWh", 1e6],
    ["energy", "Unit (= 1 kWh)", 1],
    ["energy", "MJ", 1 / 3.6],
    ["energy", "GJ", 1000 / 3.6],
    ["energy", "kcal", 1.1622222e-3],
    ["energy", "BTU", 2.93071e-4]
];

const BUILTIN_ITEMS = [
    { id: "potato", code: "ITM-001", name: "Potato", head: "Consumption", measure: "potato", unit: null, ratio: 1.92, is_builtin: true },
    { id: "water", code: "ITM-002", name: "Water", head: "Consumption", measure: "water", unit: null, ratio: 3.7, is_builtin: true },
    { id: "power", code: "ITM-003", name: "Electricity", head: "Consumption", measure: "power", unit: null, ratio: 0.2, is_builtin: true },
    { id: "fries", code: "ITM-004", name: "French fries (finished)", head: "Production", measure: "fries", unit: null, ratio: null, is_builtin: true },
    { id: "oil", code: "ITM-005", name: "Oil", head: "Consumption", measure: "other", unit: "L", ratio: 0.055, is_builtin: true },
    { id: "seed_EXPFPSCP01", code: "EXPFPSCP01", name: "Amul Happy Treats French Fries", head: "Production", measure: "potato", pw: 200, pcs: 40, is_builtin: false },
    { id: "seed_EXPFPSCP02", code: "EXPFPSCP02", name: "Amul Happy Treats French Fries", head: "Production", measure: "potato", pw: 425, pcs: 26, is_builtin: false },
    { id: "seed_EXPFPSCP03", code: "EXPFPSCP03", name: "Amul Happy Treats french Fries", head: "Production", measure: "potato", pw: 750, pcs: 16, is_builtin: false },
    { id: "seed_EXPFPSCP05", code: "EXPFPSCP05", name: "Amul Happy Treats hash Brown", head: "Production", measure: "potato", pw: 360, pcs: 26, is_builtin: false },
    { id: "seed_EXPFPSCP06", code: "EXPFPSCP06", name: "Amul Happy Trats Aloo Tikki", head: "Production", measure: "potato", pw: 400, pcs: 30, is_builtin: false },
    { id: "seed_EXPFPSCP07", code: "EXPFPSCP07", name: "Amul Happy Treats veg Burger Patty", head: "Production", measure: "potato", pw: 360, pcs: 30, is_builtin: false },
    { id: "seed_EXPFPSCP08", code: "EXPFPSCP08", name: "Amul Happy treats Vaggie Stix", head: "Production", measure: "potato", pw: 425, pcs: 26, is_builtin: false },
    { id: "seed_EXPFPSCP10", code: "EXPFPSCP10", name: "Amul Happy Treats Veg Burger Patty", head: "Production", measure: "potato", pw: 360, pcs: 24, is_builtin: false },
    { id: "seed_EXPFPSIP04", code: "EXPFPSIP04", name: "Amul French Fries", head: "Production", measure: "potato", pw: 2.5, pcs: 4, is_builtin: false }
];

const DEFAULT_SHIFTS = [
    { id: "A", name: "A", start_hour: 6, sort_order: 0, in_charge: "Not assigned", qa_lead: "Not assigned", tech_lead: "Not assigned" },
    { id: "B", name: "B", start_hour: 14, sort_order: 1, in_charge: "Not assigned", qa_lead: "Not assigned", tech_lead: "Not assigned" },
    { id: "C", name: "C", start_hour: 22, sort_order: 2, in_charge: "Not assigned", qa_lead: "Not assigned", tech_lead: "Not assigned" }
];

const DEFAULT_RATES = [
    ["kwh", "Electricity", 7.6, "₹/kWh"],
    ["steam", "Steam", 2100, "₹/MT"],
    ["water", "Water", 18, "₹/KL"],
    ["oil", "Palm oil", 120, "₹/kg"],
    ["labour", "Labour", 1750, "₹/h"]
];

export const initializeSchema = async () => {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS plc_readings (
            id BIGSERIAL PRIMARY KEY,
            temperature DOUBLE PRECISION NOT NULL,
            pressure DOUBLE PRECISION NOT NULL,
            motor_status BOOLEAN NOT NULL,
            telemetry JSONB,
            recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        ALTER TABLE plc_readings
        ADD COLUMN IF NOT EXISTS telemetry JSONB;

        CREATE INDEX IF NOT EXISTS idx_plc_readings_recorded_at
        ON plc_readings (recorded_at DESC);

        CREATE TABLE IF NOT EXISTS shifts (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL UNIQUE,
            start_hour INTEGER NOT NULL CHECK (start_hour >= 0 AND start_hour < 24),
            sort_order INTEGER NOT NULL DEFAULT 0,
            in_charge TEXT NOT NULL DEFAULT 'Not assigned',
            qa_lead TEXT NOT NULL DEFAULT 'Not assigned',
            tech_lead TEXT NOT NULL DEFAULT 'Not assigned',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS packaging_rules (
            id TEXT PRIMARY KEY,
            box_type TEXT NOT NULL,
            packet_type TEXT NOT NULL,
            packets_per_box INTEGER NOT NULL CHECK (packets_per_box > 0),
            packet_kg DOUBLE PRECISION NOT NULL CHECK (packet_kg > 0),
            packet_size DOUBLE PRECISION,
            packet_unit TEXT,
            density DOUBLE PRECISION,
            is_primary BOOLEAN NOT NULL DEFAULT false,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS units (
            id SERIAL PRIMARY KEY,
            kind TEXT NOT NULL CHECK (kind IN ('mass', 'volume', 'energy')),
            name TEXT NOT NULL,
            factor_to_base DOUBLE PRECISION NOT NULL CHECK (factor_to_base > 0),
            is_builtin BOOLEAN NOT NULL DEFAULT false,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            UNIQUE (kind, name)
        );

        CREATE TABLE IF NOT EXISTS items (
            id TEXT PRIMARY KEY,
            code TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            head TEXT NOT NULL CHECK (head IN ('Production', 'Consumption', 'Wastage')),
            measure TEXT NOT NULL CHECK (measure IN ('potato', 'water', 'power', 'fries', 'other')),
            unit TEXT,
            default_unit TEXT,
            rule_id TEXT,
            packet_weight_g DOUBLE PRECISION,
            pieces_per_packet INTEGER,
            unit_weight_kg DOUBLE PRECISION,
            ratio_per_kg_fries DOUBLE PRECISION,
            is_builtin BOOLEAN NOT NULL DEFAULT false,
            is_deleted BOOLEAN NOT NULL DEFAULT false,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS manual_entries (
            id TEXT PRIMARY KEY,
            entry_no TEXT NOT NULL,
            entry_type TEXT NOT NULL CHECK (entry_type IN ('Production', 'Consumption', 'Wastage')),
            ts0 TIMESTAMPTZ NOT NULL,
            ref TEXT NOT NULL DEFAULT '',
            entered_by TEXT NOT NULL DEFAULT '—',
            note TEXT NOT NULL DEFAULT '',
            lines JSONB NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_manual_entries_ts0
        ON manual_entries (ts0 DESC);

        CREATE TABLE IF NOT EXISTS quick_entries (
            id TEXT PRIMARY KEY,
            entry_no TEXT NOT NULL,
            recorded_at TIMESTAMPTZ NOT NULL,
            category TEXT NOT NULL,
            item_key TEXT NOT NULL,
            item_name TEXT NOT NULL,
            value DOUBLE PRECISION NOT NULL,
            unit TEXT NOT NULL,
            entered_by TEXT NOT NULL DEFAULT '—',
            note TEXT NOT NULL DEFAULT '',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_quick_entries_recorded_at
        ON quick_entries (recorded_at DESC);

        CREATE TABLE IF NOT EXISTS plant_rates (
            key TEXT PRIMARY KEY,
            label TEXT NOT NULL,
            rate DOUBLE PRECISION NOT NULL,
            unit TEXT NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS plc_events (
            id BIGSERIAL PRIMARY KEY,
            event_type TEXT NOT NULL,
            severity TEXT NOT NULL DEFAULT 'info',
            message TEXT NOT NULL,
            details JSONB,
            recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_plc_events_recorded_at
        ON plc_events (recorded_at DESC);

        CREATE TABLE IF NOT EXISTS plc_sensor_tags (
            tag_name TEXT PRIMARY KEY,
            tag_key TEXT NOT NULL UNIQUE,
            s7_address TEXT NOT NULL,
            tia_address TEXT NOT NULL,
            data_type TEXT NOT NULL,
            category TEXT NOT NULL,
            unit TEXT NOT NULL DEFAULT '',
            instrument TEXT NOT NULL DEFAULT '',
            description TEXT NOT NULL DEFAULT '',
            hmi_logged BOOLEAN NOT NULL DEFAULT false,
            display_name TEXT,
            section TEXT NOT NULL DEFAULT 'other',
            enabled BOOLEAN NOT NULL DEFAULT true,
            simulation_enabled BOOLEAN NOT NULL DEFAULT false,
            simulation_address TEXT,
            min_scale DOUBLE PRECISION,
            max_scale DOUBLE PRECISION,
            decimal_places INTEGER NOT NULL DEFAULT 2,
            sort_order INTEGER NOT NULL DEFAULT 100,
            scale_raw_max DOUBLE PRECISION,
            is_builtin BOOLEAN NOT NULL DEFAULT true,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        ALTER TABLE plc_sensor_tags ADD COLUMN IF NOT EXISTS display_name TEXT;
        ALTER TABLE plc_sensor_tags ADD COLUMN IF NOT EXISTS section TEXT NOT NULL DEFAULT 'other';
        ALTER TABLE plc_sensor_tags ADD COLUMN IF NOT EXISTS enabled BOOLEAN NOT NULL DEFAULT true;
        ALTER TABLE plc_sensor_tags ADD COLUMN IF NOT EXISTS simulation_enabled BOOLEAN NOT NULL DEFAULT false;
        ALTER TABLE plc_sensor_tags ADD COLUMN IF NOT EXISTS simulation_address TEXT;
        ALTER TABLE plc_sensor_tags ADD COLUMN IF NOT EXISTS min_scale DOUBLE PRECISION;
        ALTER TABLE plc_sensor_tags ADD COLUMN IF NOT EXISTS max_scale DOUBLE PRECISION;
        ALTER TABLE plc_sensor_tags ADD COLUMN IF NOT EXISTS decimal_places INTEGER NOT NULL DEFAULT 2;
        ALTER TABLE plc_sensor_tags ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 100;
        ALTER TABLE plc_sensor_tags ADD COLUMN IF NOT EXISTS scale_raw_max DOUBLE PRECISION;
        ALTER TABLE plc_sensor_tags ADD COLUMN IF NOT EXISTS is_builtin BOOLEAN NOT NULL DEFAULT true;

        CREATE TABLE IF NOT EXISTS plc_tag_readings (
            id BIGSERIAL PRIMARY KEY,
            tag_key TEXT NOT NULL,
            value_num DOUBLE PRECISION,
            value_bool BOOLEAN,
            value_text TEXT,
            quality TEXT NOT NULL DEFAULT 'GOOD',
            unit TEXT NOT NULL DEFAULT '',
            tag_source TEXT NOT NULL DEFAULT 'sensors',
            recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_plc_tag_readings_tag_time
        ON plc_tag_readings (tag_key, recorded_at DESC);

        CREATE INDEX IF NOT EXISTS idx_plc_tag_readings_recorded_at
        ON plc_tag_readings (recorded_at DESC);

        CREATE TABLE IF NOT EXISTS plc_sensor_readings (
            id BIGSERIAL PRIMARY KEY,
            recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            tt_01_c DOUBLE PRECISION,
            tt_02_c DOUBLE PRECISION,
            tt_03_c DOUBLE PRECISION,
            tt_04_c DOUBLE PRECISION,
            tt_05_c DOUBLE PRECISION,
            tt_06_c DOUBLE PRECISION,
            tt_07_c DOUBLE PRECISION,
            tt_08_c DOUBLE PRECISION,
            pt_01_bar DOUBLE PRECISION,
            pt_02_bar DOUBLE PRECISION,
            pt_03_bar DOUBLE PRECISION,
            pt_04_bar DOUBLE PRECISION,
            pt_05_bar DOUBLE PRECISION,
            pt_06_bar DOUBLE PRECISION,
            pt_07_bar DOUBLE PRECISION,
            pt_08_bar DOUBLE PRECISION,
            pt_09_bar DOUBLE PRECISION,
            pt_10_bar DOUBLE PRECISION,
            ft1_sai DOUBLE PRECISION,
            ft2_sai DOUBLE PRECISION,
            ft3_sai DOUBLE PRECISION,
            ft4_sai DOUBLE PRECISION,
            ft5_sai DOUBLE PRECISION,
            ft6_sai DOUBLE PRECISION,
            ft7_sai DOUBLE PRECISION,
            ft8_sai DOUBLE PRECISION,
            ft9_sai DOUBLE PRECISION,
            ft_01_total DOUBLE PRECISION,
            ft_02_total DOUBLE PRECISION,
            ft_03_total DOUBLE PRECISION,
            ft_04_total DOUBLE PRECISION,
            ft_05_total DOUBLE PRECISION,
            ft_06_total DOUBLE PRECISION,
            ft_07_total DOUBLE PRECISION,
            ft_08_total DOUBLE PRECISION,
            ft_09_total DOUBLE PRECISION,
            voltage_1_pn DOUBLE PRECISION,
            voltage_2_pn DOUBLE PRECISION,
            voltage_3_pn DOUBLE PRECISION,
            voltage_l1_l2 DOUBLE PRECISION,
            voltage_l2_l3 DOUBLE PRECISION,
            voltage_l3_l1 DOUBLE PRECISION,
            current_1 DOUBLE PRECISION,
            current_2 DOUBLE PRECISION,
            current_3 DOUBLE PRECISION,
            frequency_hz DOUBLE PRECISION,
            kva DOUBLE PRECISION,
            kw_active_power DOUBLE PRECISION,
            reactive_power DOUBLE PRECISION,
            total_power_factor DOUBLE PRECISION,
            kw DOUBLE PRECISION,
            kwh BIGINT,
            sp_pid1 DOUBLE PRECISION,
            sp_pid2 DOUBLE PRECISION,
            pid_1 DOUBLE PRECISION,
            pid_2 DOUBLE PRECISION,
            pid1_out DOUBLE PRECISION,
            pid2_out DOUBLE PRECISION,
            faults JSONB,
            scaling JSONB,
            raw_tags JSONB NOT NULL,
            bad_tags JSONB
        );

        CREATE INDEX IF NOT EXISTS idx_plc_sensor_readings_recorded_at
        ON plc_sensor_readings (recorded_at DESC);

        CREATE TABLE IF NOT EXISTS plc_sensor_scales (
            sensor_tag TEXT PRIMARY KEY,
            min_scale DOUBLE PRECISION,
            max_scale DOUBLE PRECISION,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
    `);

    for (const rawTag of CSV_SENSOR_TAGS) {
        const tag = enrichCatalogTag(rawTag);
        await pool.query(
            `INSERT INTO plc_sensor_tags (
                tag_name, tag_key, s7_address, tia_address, data_type, category, unit,
                instrument, description, hmi_logged, display_name, section, enabled,
                simulation_enabled, simulation_address, min_scale, max_scale,
                decimal_places, sort_order, scale_raw_max, is_builtin, updated_at
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, NOW())
             ON CONFLICT (tag_name) DO UPDATE SET
                display_name = COALESCE(plc_sensor_tags.display_name, EXCLUDED.display_name),
                section = CASE
                    WHEN plc_sensor_tags.section IS NULL OR plc_sensor_tags.section = '' OR plc_sensor_tags.section = 'other'
                    THEN EXCLUDED.section
                    ELSE plc_sensor_tags.section
                END,
                unit = CASE WHEN plc_sensor_tags.unit = '' THEN EXCLUDED.unit ELSE plc_sensor_tags.unit END,
                simulation_enabled = CASE
                    WHEN plc_sensor_tags.simulation_address IS NULL AND EXCLUDED.simulation_enabled = true
                    THEN true
                    ELSE plc_sensor_tags.simulation_enabled
                END,
                simulation_address = COALESCE(plc_sensor_tags.simulation_address, EXCLUDED.simulation_address),
                min_scale = COALESCE(plc_sensor_tags.min_scale, EXCLUDED.min_scale),
                max_scale = COALESCE(plc_sensor_tags.max_scale, EXCLUDED.max_scale),
                decimal_places = CASE
                    WHEN plc_sensor_tags.display_name IS NULL THEN EXCLUDED.decimal_places
                    ELSE plc_sensor_tags.decimal_places
                END,
                sort_order = CASE
                    WHEN plc_sensor_tags.display_name IS NULL THEN EXCLUDED.sort_order
                    ELSE plc_sensor_tags.sort_order
                END,
                scale_raw_max = COALESCE(plc_sensor_tags.scale_raw_max, EXCLUDED.scale_raw_max)`,
            [
                tag.tagName,
                tag.key,
                tag.s7Address,
                tag.tiaAddress,
                tag.dataType,
                tag.category,
                tag.unit || "",
                tag.instrument || "",
                tag.description || "",
                Boolean(tag.hmiLogged),
                tag.displayName,
                tag.section,
                Boolean(tag.enabled),
                Boolean(tag.simulationEnabled),
                tag.simulationAddress,
                tag.minScale,
                tag.maxScale,
                tag.decimalPlaces,
                tag.sortOrder,
                tag.scaleRawMax,
                Boolean(tag.isBuiltin)
            ]
        );
    }

    const shiftCount = await pool.query("SELECT COUNT(*)::int AS cnt FROM shifts");
    if (shiftCount.rows[0].cnt === 0) {
        for (const s of DEFAULT_SHIFTS) {
            await pool.query(
                `INSERT INTO shifts (id, name, start_hour, sort_order, in_charge, qa_lead, tech_lead)
                 VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
                [s.id, s.name, s.start_hour, s.sort_order, s.in_charge, s.qa_lead, s.tech_lead]
            );
        }
    }

    const ruleCount = await pool.query("SELECT COUNT(*)::int AS cnt FROM packaging_rules");
    if (ruleCount.rows[0].cnt === 0) {
        await pool.query(
            `INSERT INTO packaging_rules (id, box_type, packet_type, packets_per_box, packet_kg, packet_size, packet_unit, density, is_primary)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (id) DO NOTHING`,
            ["r1", "Box", "Packet", 10, 2.5, 2.5, "kg", null, true]
        );
    }

    const unitCount = await pool.query("SELECT COUNT(*)::int AS cnt FROM units");
    if (unitCount.rows[0].cnt === 0) {
        for (const [kind, name, factor] of BUILTIN_UNITS) {
            await pool.query(
                `INSERT INTO units (kind, name, factor_to_base, is_builtin)
                 VALUES ($1, $2, $3, true) ON CONFLICT (kind, name) DO NOTHING`,
                [kind, name, factor]
            );
        }
    }

    const itemCount = await pool.query("SELECT COUNT(*)::int AS cnt FROM items");
    if (itemCount.rows[0].cnt === 0) {
        for (const it of BUILTIN_ITEMS) {
            await pool.query(
                `INSERT INTO items (id, code, name, head, measure, unit, packet_weight_g, pieces_per_packet, ratio_per_kg_fries, is_builtin, is_deleted)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, false) ON CONFLICT (id) DO NOTHING`,
                [
                    it.id,
                    it.code,
                    it.name,
                    it.head,
                    it.measure,
                    it.unit || null,
                    it.pw || null,
                    it.pcs || null,
                    it.ratio || null,
                    Boolean(it.is_builtin)
                ]
            );
        }
    }

    const rateCount = await pool.query("SELECT COUNT(*)::int AS cnt FROM plant_rates");
    if (rateCount.rows[0].cnt === 0) {
        for (const [key, label, rate, unit] of DEFAULT_RATES) {
            await pool.query(
                `INSERT INTO plant_rates (key, label, rate, unit)
                 VALUES ($1, $2, $3, $4) ON CONFLICT (key) DO NOTHING`,
                [key, label, rate, unit]
            );
        }
    }

    console.log("PostgreSQL schema initialized");
};
