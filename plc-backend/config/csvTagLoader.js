import { PLANT_SENSOR_TAGS } from "./sensorTagsCatalog.js";

/**
 * RFC-4180 CSV parser supporting quoted fields containing commas and escaped quotes.
 */
export function parseCsvText(text) {
    const cleanText = text.replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < cleanText.length; i += 1) {
        const ch = cleanText[i];
        const next = cleanText[i + 1];

        if (inQuotes) {
            if (ch === '"' && next === '"') {
                field += '"';
                i += 1;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                field += ch;
            }
        } else if (ch === '"') {
            inQuotes = true;
        } else if (ch === ",") {
            row.push(field);
            field = "";
        } else if (ch === "\r" && next === "\n") {
            row.push(field);
            rows.push(row);
            row = [];
            field = "";
            i += 1;
        } else if (ch === "\n" || ch === "\r") {
            row.push(field);
            rows.push(row);
            row = [];
            field = "";
        } else {
            field += ch;
        }
    }

    if (field.length > 0 || row.length > 0) {
        row.push(field);
        rows.push(row);
    }

    if (rows.length === 0) return [];
    const headers = rows[0].map((h) => h.trim());
    return rows
        .slice(1)
        .filter((r) => r.some((c) => String(c || "").trim() !== ""))
        .map((r) => {
            const obj = {};
            headers.forEach((h, idx) => {
                obj[h] = (r[idx] ?? "").trim();
            });
            return obj;
        });
}

/**
 * Converts Siemens TIA Portal address (%IW96, %MD8000, %M50.0, %DB2.DBD16) + data_type
 * into the exact nodes7 address string (II96, MR8000, MDI3054, M50.0, DB2,REAL16).
 */
export function toNodes7Address(rawAddr, dataType) {
    const addr = String(rawAddr || "").trim().toUpperCase().replace(/^%/, "");
    const dt = String(dataType || "").trim().toLowerCase();
    if (!addr) return null;

    // DB member like DB2.DBD1096 or DB1.DBX8.0
    const dbMatch = addr.match(/^DB(\d+)\.DB([XBWD])(\d+(?:\.\d+)?)$/);
    if (dbMatch) {
        const [, dbNum, sizeCode, offset] = dbMatch;
        let n7Type = "REAL";
        if (dt === "bool" || sizeCode === "X") n7Type = "X";
        else if (dt === "byte" || sizeCode === "B") n7Type = "BYTE";
        else if (dt === "int") n7Type = "INT";
        else if (dt === "word" || dt === "uint") n7Type = "WORD";
        else if (dt === "dint") n7Type = "DINT";
        else if (dt === "dword" || dt === "udint") n7Type = "DWORD";
        else if (dt === "real" || dt === "float") n7Type = "REAL";
        else if (sizeCode === "W") n7Type = "WORD";
        else if (sizeCode === "D") n7Type = "REAL";
        return `DB${dbNum},${n7Type}${offset}`;
    }

    // Bit addresses: M50.0, I0.0, Q0.0
    const bitMatch = addr.match(/^([IQM])(\d+\.\d+)$/);
    if (bitMatch) {
        return `${bitMatch[1]}${bitMatch[2]}`;
    }

    // Byte / Word / DWord addresses: IW96, QW160, MW6000, MD8000
    const areaMatch = addr.match(/^([IQM])([BWD])(\d+)$/);
    if (!areaMatch) return null;
    const [, area, width, offset] = areaMatch;

    if (width === "B") {
        return `${area}B${offset}`;
    }
    if (width === "W") {
        return dt === "int" ? `${area}I${offset}` : `${area}W${offset}`;
    }
    if (width === "D") {
        if (dt === "real" || dt === "float") return `${area}R${offset}`;
        if (dt === "dint") return `${area}DI${offset}`;
        return `${area}D${offset}`;
    }
    return null;
}

export function sanitizeTagKey(tagName) {
    return String(tagName || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
}

/**
 * Canonical tag key format across backend, DB, Socket.IO and React UI:
 * e.g. "TT_01", "tt_01", "TT-01" all canonicalize to "TT_01".
 */
export function canonicalizeTagKey(tagName) {
    return String(tagName || "")
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
}

const VALID_NODES7_PATTERN =
    /^(?:DB\d+,(?:X\d+\.\d+|BIT\d+\.\d+|BYTE\d+|CHAR\d+|INT\d+|DINT\d+|WORD\d+|DWORD\d+|REAL\d+|R\d+|STRING\d+(?:\.\d+)?)|(?:I|Q|M)\d+\.\d+|(?:I|Q|M)(?:B|W|I|D|DI|R)\d+)$/i;

/**
 * Accepts either TIA format (%IW96, %MD8000, %DB2.DBD2, %M50.0) or direct
 * nodes7 format (DB2,REAL2, II96, MR8000, M50.0) and validates it.
 */
export function resolvePlcAddress(rawAddr, dataType = "REAL") {
    const trimmed = String(rawAddr || "").trim();
    if (!trimmed) return { valid: false, s7Address: null, tiaAddress: null };

    const upper = trimmed.toUpperCase();
    // Already nodes7 format?
    if (VALID_NODES7_PATTERN.test(upper)) {
        return { valid: true, s7Address: upper, tiaAddress: trimmed };
    }

    // Try TIA Portal format (%IW96, DB2.DBD2, %M50.0)
    const converted = toNodes7Address(trimmed, dataType);
    if (converted && VALID_NODES7_PATTERN.test(converted)) {
        return { valid: true, s7Address: converted.toUpperCase(), tiaAddress: trimmed };
    }

    return { valid: false, s7Address: null, tiaAddress: null };
}

const SIMULATION_TEMPERATURE_SEED = {
    TT_01: "DB2,REAL2",
    TT_02: "DB2,REAL42",
    TT_03: "DB2,REAL82",
    TT_04: "DB2,REAL122",
    TT_05: "DB2,REAL162",
    TT_06: "DB2,REAL202",
    TT_07: "DB2,REAL242",
    TT_08: "DB2,REAL282"
};

const BUILTIN_DISPLAY_META = {
    TT_05: { name: "Steam Line Main Header Temp", section: "steam", unit: "°C", dec: 1, min: 0, max: 200, order: 10 },
    PT_05: { name: "Steam Main Header Pressure", section: "steam", unit: "Bar", dec: 2, min: 0, max: 25, order: 20 },
    PT_06: { name: "Steam Accumulator Pressure", section: "steam", unit: "Bar", dec: 2, min: 0, max: 25, order: 30 },
    PT_07: { name: "FF Dryer Steam Pressure", section: "steam", unit: "Bar", dec: 2, min: 0, max: 16, order: 40 },
    PT_09: { name: "Blancher / Cooker Steam Pressure", section: "steam", unit: "Bar", dec: 2, min: 0, max: 16, order: 50 },
    PT_10: { name: "Fryer Blancher Steam Pressure", section: "steam", unit: "Bar", dec: 2, min: 0, max: 16, order: 60 },
    FT1_SAI: { name: "HP Steam Line Flow", section: "steam", unit: "kg/hr", dec: 0, min: 0, max: 4000, order: 70 },
    FT2_SAI: { name: "Condensate Line Flow", section: "steam", unit: "Ltr/hr", dec: 0, min: 0, max: 4000, order: 80 },

    TT_06: { name: "PHE Outlet Temperature", section: "hot_water", unit: "°C", dec: 1, min: 0, max: 150, order: 10 },

    TT_01: { name: "Filtrate Header Temperature", section: "filtrate_water", unit: "°C", dec: 1, min: 0, max: 100, order: 10 },
    PT_01: { name: "Filtrate Header Pressure", section: "filtrate_water", unit: "Bar", dec: 2, min: 0, max: 10, order: 20 },
    FT3_SAI: { name: "Raw Water Flow", section: "filtrate_water", unit: "m³/h", dec: 2, min: 0, max: 30, order: 30 },

    TT_02: { name: "Soft Water Temperature", section: "soft_water", unit: "°C", dec: 1, min: 0, max: 100, order: 10 },
    PT_02: { name: "Soft Water Pressure", section: "soft_water", unit: "Bar", dec: 2, min: 0, max: 10, order: 20 },
    FT4_SAI: { name: "Soft Water Flow", section: "soft_water", unit: "m³/h", dec: 2, min: 0, max: 30, order: 30 },

    PT_04: { name: "Air Line Header Pressure", section: "compressor_air", unit: "Bar", dec: 2, min: 0, max: 12, order: 10 },
    FT6_SAI: { name: "Air Line Flow", section: "compressor_air", unit: "Nm³/h", dec: 1, min: 0, max: 250, order: 20 },

    TT_03: { name: "Chilled Water Header Temp", section: "chilled_water", unit: "°C", dec: 1, min: -10, max: 50, order: 10 },
    TT_04: { name: "Retrograder Header Temp", section: "chilled_water", unit: "°C", dec: 1, min: -10, max: 50, order: 20 },
    PT_03: { name: "Chilled Water Pressure", section: "chilled_water", unit: "Bar", dec: 2, min: 0, max: 10, order: 30 },
    FT7_SAI: { name: "Chilled Water Flow", section: "chilled_water", unit: "m³/h", dec: 2, min: 0, max: 40, order: 40 },
    FT5_SAI: { name: "RO Water Flow", section: "chilled_water", unit: "m³/h", dec: 2, min: 0, max: 20, order: 50 },

    TT_07: { name: "Oil Tank Temp (FF Line)", section: "vegetable_oil", unit: "°C", dec: 1, min: 0, max: 250, order: 10 },
    TT_08: { name: "Oil Tank Temp (SP Line)", section: "vegetable_oil", unit: "°C", dec: 1, min: 0, max: 250, order: 20 },
    FT8_SAI: { name: "Veg Oil Flow (FF Line)", section: "vegetable_oil", unit: "m³/h", dec: 4, min: 0, max: 0.2, order: 30 },
    FT9_SAI: { name: "Veg Oil Flow (SP Line)", section: "vegetable_oil", unit: "m³/h", dec: 4, min: 0, max: 0.2, order: 40 },
};

export function enrichCatalogTag(t) {
    const meta = BUILTIN_DISPLAY_META[t.tagName];
    const simAddr = SIMULATION_TEMPERATURE_SEED[t.tagName] || null;
    const isAnalogRawInt =
        (t.category === "temperature" || t.category === "pressure") &&
        String(t.dataType || "").toLowerCase() === "int";

    let section = meta?.section || "other";
    if (!meta) {
        if (t.category === "power") section = "power_meter";
        else if (t.category === "pid") section = "pid";
        else if (t.category === "fault") section = "diagnostics";
        else if (t.category === "scaling") section = "scaling";
        else if (t.category === "flow_raw" || t.category === "flow_total") section = "flow_aux";
        else if (t.category === "pressure") section = "pressure_aux";
    }

    let category = t.category || "other";
    if (category === "flow_scaled") category = "flow";
    if (category === "power") {
        if (/voltage/i.test(t.tagName)) category = "voltage";
        else if (/current/i.test(t.tagName)) category = "current";
        else category = "power";
    }

    return {
        ...t,
        canonicalKey: canonicalizeTagKey(t.tagName),
        displayName: meta?.name || t.description || t.tagName,
        category,
        section,
        unit: meta?.unit ?? t.unit ?? "",
        decimalPlaces: meta?.dec ?? (category === "flow" ? 2 : category === "temperature" ? 1 : 2),
        minScale: meta?.min ?? null,
        maxScale: meta?.max ?? null,
        sortOrder: meta?.order ?? 100,
        scaleRawMax: isAnalogRawInt ? 27648 : null,
        enabled: true,
        simulationEnabled: Boolean(simAddr),
        simulationAddress: simAddr,
        isBuiltin: true
    };
}

const IGNORED_TAG_PATTERN =
    /^(Tag_\d+|AI_SPARE_\d+|AO_SPARE_\d+|Clock_|FirstScan|DiagStatusUpdate|AlwaysTRUE|AlwaysFALSE|System_Byte|1S PULSE|1MIN PULSE|1_H|DT_TIME|ScripTag|test|row|test3|TIME|ScreenNo|CurrentUser|AlarmVisible|daily_consu_24h)/i;

function classifyTag(row) {
    const name = row.tag_name;
    const desc = row.description || "";
    const unitRaw = row.unit_from_hmi || "";

    if (/\.SimValue$/i.test(name)) return { category: "simulation", unit: unitRaw };
    if (/_FLT$/i.test(name)) return { category: "fault", unit: "bool" };
    if (/(SCL|SCH)$/i.test(name)) return { category: "scaling", unit: "" };
    if (/^TT_\d+$/i.test(name)) return { category: "temperature", unit: unitRaw || "°C" };
    if (/^PT_\d+$/i.test(name)) return { category: "pressure", unit: unitRaw || "bar" };
    if (/^FT\d+_SAI$/i.test(name)) {
        let unit = unitRaw || "m³/hr";
        if (name === "FT1_SAI") unit = unitRaw || "kg/hr";
        if (name === "FT6_SAI") unit = unitRaw || "Nm³/hr";
        return { category: "flow_scaled", unit };
    }
    if (/^FT_\d+$/i.test(name)) return { category: "flow_raw", unit: unitRaw || "raw" };
    if (/^FT_\d+_TOTAL$/i.test(name)) return { category: "flow_total", unit: unitRaw || "total" };
    if (/^(VOLTAGE|voltage|CURRENT|FREQUNCY|KVA|KW|REACTIVE|TOTAL_POWER_FACTOR|Current Unbalance|Voltage Unbalance)/i.test(name)) {
        let unit = unitRaw;
        if (!unit) {
            if (/voltage/i.test(name)) unit = "V";
            else if (/current/i.test(name) && !/unbalance/i.test(name)) unit = "A";
            else if (/frequncy/i.test(name)) unit = "Hz";
            else if (name === "KVA") unit = "kVA";
            else if (name === "KW_ACTIVE_POWER" || name === "KW") unit = "kW";
            else if (name === "REACTIVE_POWER") unit = "kVAr";
            else if (name === "KWH") unit = "kWh";
            else if (name === "TOTAL_POWER_FACTOR") unit = "PF";
            else unit = "%";
        }
        return { category: "power", unit };
    }
    if (/PID/i.test(name) || /PID/i.test(desc)) return { category: "pid", unit: unitRaw || "" };
    return { category: "other", unit: unitRaw };
}

export function loadCsvSensorTags() {
    return PLANT_SENSOR_TAGS;
}

export const CSV_SENSOR_TAGS = PLANT_SENSOR_TAGS;

export const CSV_NODES7_VARIABLES = Object.fromEntries(
    CSV_SENSOR_TAGS.map((t) => [t.key, t.s7Address])
);

/**
 * Computes Siemens analog engineering value from 0..27648 count + SCL/SCH limits.
 */
export function computeAnalogScaled(rawVal, sclLow, sclHigh) {
    if (typeof rawVal !== "number" || !Number.isFinite(rawVal)) return null;
    if (
        typeof sclLow === "number" &&
        typeof sclHigh === "number" &&
        Number.isFinite(sclLow) &&
        Number.isFinite(sclHigh) &&
        sclHigh > sclLow
    ) {
        const clamped = Math.max(-4864, Math.min(32511, rawVal));
        return +(sclLow + (clamped / 27648) * (sclHigh - sclLow)).toFixed(2);
    }
    return null;
}

export function buildCsvSensorSnapshot(rawValues = {}, scaleOverrides = {}) {
    const cleanValues = {};
    const badTags = [];
    const faults = {};
    const scaling = {};

    for (const t of CSV_SENSOR_TAGS) {
        const val = rawValues[t.key];
        if (val === undefined || val === null || (typeof val === "string" && val.startsWith("BAD"))) {
            badTags.push(t.tagName);
            continue;
        }
        if (t.dataType.toLowerCase() === "bool") {
            cleanValues[t.key] = Boolean(val);
            if (t.category === "fault") faults[t.tagName] = Boolean(val);
        } else if (typeof val === "number" && Number.isFinite(val)) {
            const rounded =
                t.dataType.toLowerCase() === "real" || t.dataType.toLowerCase() === "float"
                    ? +val.toFixed(3)
                    : val;
            cleanValues[t.key] = rounded;
            if (t.category === "scaling") scaling[t.tagName] = rounded;
        }
    }

    const resolveRange = (tagUpper, sclKey, schKey) => {
        const ov = scaleOverrides[tagUpper] || scaleOverrides[tagUpper.replace("_", "-")] || null;
        const minVal =
            ov && typeof ov.minScale === "number" && Number.isFinite(ov.minScale)
                ? ov.minScale
                : cleanValues[sclKey];
        const maxVal =
            ov && typeof ov.maxScale === "number" && Number.isFinite(ov.maxScale)
                ? ov.maxScale
                : cleanValues[schKey];
        if (typeof minVal === "number" && Number.isFinite(minVal)) {
            scaling[`${tagUpper}SCL`] = minVal;
        }
        if (typeof maxVal === "number" && Number.isFinite(maxVal)) {
            scaling[`${tagUpper}SCH`] = maxVal;
        }
        return { minVal, maxVal };
    };

    const scaled = {};
    // TT_01..TT_08 scaled °C — always computed from raw PLC SCL/SCH so UI Min/Max edits do not alter Act Value
    for (let i = 1; i <= 8; i += 1) {
        const pad = String(i).padStart(2, "0");
        const raw = cleanValues[`tt_${pad}`];
        resolveRange(`TT_${pad}`, `tt_${pad}scl`, `tt_${pad}sch`);
        scaled[`tt_${pad}_c`] = computeAnalogScaled(
            raw,
            cleanValues[`tt_${pad}scl`],
            cleanValues[`tt_${pad}sch`]
        );
    }
    // PT_01..PT_10 scaled bar — always computed from raw PLC SCL/SCH
    for (let i = 1; i <= 10; i += 1) {
        const pad = String(i).padStart(2, "0");
        const raw = cleanValues[`pt_${pad}`];
        resolveRange(`PT_${pad}`, `pt_${pad}scl`, `pt_${pad}sch`);
        scaled[`pt_${pad}_bar`] = computeAnalogScaled(
            raw,
            cleanValues[`pt_${pad}scl`],
            cleanValues[`pt_${pad}sch`]
        );
    }
    // FT_01..FT_09 scaling limits
    for (let i = 1; i <= 9; i += 1) {
        const pad = String(i).padStart(2, "0");
        resolveRange(`FT_${pad}`, `ft_${pad}scl`, `ft_${pad}sch`);
    }

    return {
        values: cleanValues,
        scaled,
        faults,
        scaling,
        summary: {
            totalConfigured: CSV_SENSOR_TAGS.length,
            validCount: Object.keys(cleanValues).length,
            badCount: badTags.length,
            badTags
        }
    };
}
