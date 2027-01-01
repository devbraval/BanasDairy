import pool from "../config/db.js";
import env from "../config/env.js";
import {
    CSV_SENSOR_TAGS,
    canonicalizeTagKey,
    enrichCatalogTag,
    resolvePlcAddress,
    sanitizeTagKey
} from "../config/csvTagLoader.js";

export const SUPPORTED_DATA_TYPES = [
    "REAL",
    "INT",
    "DINT",
    "WORD",
    "DWORD",
    "BYTE",
    "BOOL",
    "STRING"
];

export const DEFAULT_SECTIONS = [
    { key: "steam", label: "Steam Network & Condensate", column: 1, accent: "#e0533d" },
    { key: "hot_water", label: "Hot Water System", column: 1, accent: "#f08a24" },
    { key: "filtrate_water", label: "Filterate Water", column: 2, accent: "#20a37a" },
    { key: "soft_water", label: "Soft Water System", column: 2, accent: "#1aa3e8" },
    { key: "compressor_air", label: "Compressor Air", column: 2, accent: "#64748b" },
    { key: "chilled_water", label: "Chilled Water", column: 3, accent: "#2f80ed" },
    { key: "vegetable_oil", label: "Vegitable Oil Pipe", column: 3, accent: "#e2b012" },
    { key: "power_meter", label: "Power Meter PAC3200", column: 0, accent: "#0d3b6e" }
];

const normalizeDataType = (dt) => {
    const u = String(dt || "REAL").trim().toUpperCase();
    if (u === "FLOAT") return "REAL";
    if (u === "BOOLEAN") return "BOOL";
    return u;
};

const normalizeSectionSlug = (sec) => {
    const s = String(sec || "other")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
    return s || "other";
};

const normalizeCategorySlug = (cat) => {
    const s = String(cat || "other")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
    return s || "other";
};

const mapDbRowToTag = (row) => {
    const canonicalKey = canonicalizeTagKey(row.tag_name);
    const dataType = normalizeDataType(row.data_type);
    return {
        tagName: row.tag_name,
        key: canonicalKey,
        canonicalKey,
        tagKey: row.tag_key || sanitizeTagKey(row.tag_name),
        name: row.display_name || row.description || row.tag_name,
        address: row.s7_address,
        s7Address: row.s7_address,
        tiaAddress: row.tia_address || row.s7_address,
        simulationAddress: row.simulation_address || null,
        dataType,
        category: normalizeCategorySlug(row.category),
        section: normalizeSectionSlug(row.section),
        unit: row.unit || "",
        instrument: row.instrument || "",
        description: row.description || "",
        hmiLogged: Boolean(row.hmi_logged),
        enabled: row.enabled !== false,
        simulationEnabled: Boolean(row.simulation_enabled),
        minScale:
            row.min_scale !== null && row.min_scale !== undefined ? Number(row.min_scale) : null,
        maxScale:
            row.max_scale !== null && row.max_scale !== undefined ? Number(row.max_scale) : null,
        decimalPlaces: Number.isInteger(row.decimal_places) ? row.decimal_places : 2,
        sortOrder: Number.isInteger(row.sort_order) ? row.sort_order : 100,
        scaleRawMax:
            row.scale_raw_max !== null && row.scale_raw_max !== undefined
                ? Number(row.scale_raw_max)
                : null,
        isBuiltin: Boolean(row.is_builtin),
        updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null
    };
};

let cachedTags = CSV_SENSOR_TAGS.map((t) => {
    const e = enrichCatalogTag(t);
    return {
        tagName: e.tagName,
        key: e.canonicalKey,
        canonicalKey: e.canonicalKey,
        tagKey: e.key,
        name: e.displayName,
        address: e.s7Address,
        s7Address: e.s7Address,
        tiaAddress: e.tiaAddress,
        simulationAddress: e.simulationAddress,
        dataType: normalizeDataType(e.dataType),
        category: normalizeCategorySlug(e.category),
        section: normalizeSectionSlug(e.section),
        unit: e.unit || "",
        instrument: e.instrument || "",
        description: e.description || "",
        hmiLogged: Boolean(e.hmiLogged),
        enabled: e.enabled,
        simulationEnabled: e.simulationEnabled,
        minScale: e.minScale,
        maxScale: e.maxScale,
        decimalPlaces: e.decimalPlaces,
        sortOrder: e.sortOrder,
        scaleRawMax: e.scaleRawMax,
        isBuiltin: true,
        updatedAt: null
    };
});

export const loadTagCatalog = async () => {
    try {
        const res = await pool.query(
            `SELECT tag_name, tag_key, s7_address, tia_address, data_type, category, unit,
                    instrument, description, hmi_logged, display_name, section, enabled,
                    simulation_enabled, simulation_address, min_scale, max_scale,
                    decimal_places, sort_order, scale_raw_max, is_builtin, updated_at
             FROM plc_sensor_tags
             ORDER BY sort_order ASC, category ASC, tag_name ASC`
        );
        if (res.rows.length > 0) {
            cachedTags = res.rows.map(mapDbRowToTag);
        }
    } catch (error) {
        console.warn("Could not load plc_sensor_tags from PostgreSQL, using fallback catalog:", error.message);
    }
    return cachedTags;
};

export const getTagCatalogSync = () => cachedTags;

export const getTagCatalogForMode = (tagSource = env.plc.tagSource) => {
    const mode = String(tagSource || "sensors").toLowerCase();
    return cachedTags.map((t) => ({
        ...t,
        activeAddress:
            mode === "simulation" ? t.simulationAddress || t.address : t.address,
        activeInMode:
            mode === "simulation"
                ? Boolean(t.enabled && t.simulationEnabled)
                : mode === "legacy"
                  ? false
                  : Boolean(t.enabled)
    }));
};

export const getActivePollingTags = (tagSource = env.plc.tagSource) => {
    const mode = String(tagSource || "sensors").toLowerCase();
    if (mode === "legacy") {
        return [];
    }
    if (mode === "simulation") {
        return cachedTags
            .filter((t) => t.enabled && t.simulationEnabled)
            .map((t) => ({
                ...t,
                effectiveAddress: t.simulationAddress || t.address
            }));
    }
    return cachedTags
        .filter((t) => t.enabled)
        .map((t) => ({
            ...t,
            effectiveAddress: t.address
        }));
};

export const buildActiveNodes7VariablesMap = (tagSource = env.plc.tagSource) => {
    const active = getActivePollingTags(tagSource);
    const map = {};
    for (const tag of active) {
        if (tag.effectiveAddress) {
            map[tag.canonicalKey] = tag.effectiveAddress;
        }
    }
    return map;
};

export const findTagByAnyKey = (inputKey, list = cachedTags) => {
    const raw = String(inputKey || "").trim();
    if (!raw) return null;
    const canon = canonicalizeTagKey(raw);
    const lower = sanitizeTagKey(raw);
    return (
        list.find(
            (t) =>
                t.tagName === raw ||
                t.canonicalKey === canon ||
                t.tagKey === lower
        ) || null
    );
};

const makeHttpError = (statusCode, message) => {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
};

export const createDynamicTag = async (payload = {}) => {
    const canonical = canonicalizeTagKey(payload.key || payload.tagName);
    if (!canonical || !/^[A-Z0-9_]{2,48}$/.test(canonical)) {
        throw makeHttpError(
            400,
            "Tag key must be 2-48 alphanumeric/underscore characters (e.g. TT_09)"
        );
    }

    const name = String(payload.name || payload.displayName || "").trim();
    if (!name) {
        throw makeHttpError(400, "Sensor name is required");
    }

    const dataType = normalizeDataType(payload.dataType || "REAL");
    if (!SUPPORTED_DATA_TYPES.includes(dataType)) {
        throw makeHttpError(
            400,
            `Unsupported dataType '${dataType}'. Allowed: ${SUPPORTED_DATA_TYPES.join(", ")}`
        );
    }

    const rawAddress = payload.address || payload.s7Address;
    const addrCheck = resolvePlcAddress(rawAddress, dataType);
    if (!addrCheck.valid) {
        throw makeHttpError(
            400,
            `Invalid PLC address '${rawAddress || ""}'. Use S7 syntax like DB2,REAL322, %IW112, %MD8040, or %M60.0`
        );
    }

    let simAddress = null;
    if (payload.simulationAddress && String(payload.simulationAddress).trim() !== "") {
        const simCheck = resolvePlcAddress(payload.simulationAddress, dataType);
        if (!simCheck.valid) {
            throw makeHttpError(400, `Invalid simulation PLC address '${payload.simulationAddress}'`);
        }
        simAddress = simCheck.s7Address;
    }

    const category = normalizeCategorySlug(payload.category || "temperature");
    const section = normalizeSectionSlug(payload.section || "other");
    const unit = String(payload.unit || "").trim();
    const description = String(payload.description || name).trim();
    const enabled = payload.enabled !== undefined ? Boolean(payload.enabled) : true;
    const simulationEnabled =
        payload.simulationEnabled !== undefined ? Boolean(payload.simulationEnabled) : false;

    const minScale =
        payload.minScale !== undefined && payload.minScale !== null && payload.minScale !== ""
            ? Number(payload.minScale)
            : null;
    const maxScale =
        payload.maxScale !== undefined && payload.maxScale !== null && payload.maxScale !== ""
            ? Number(payload.maxScale)
            : null;

    if (minScale !== null && !Number.isFinite(minScale)) {
        throw makeHttpError(400, "Min scale must be a valid number");
    }
    if (maxScale !== null && !Number.isFinite(maxScale)) {
        throw makeHttpError(400, "Max scale must be a valid number");
    }
    if (minScale !== null && maxScale !== null && minScale >= maxScale) {
        throw makeHttpError(400, "Min scale must be less than Max scale");
    }

    const decRaw =
        payload.decimalPlaces !== undefined && payload.decimalPlaces !== null
            ? Number(payload.decimalPlaces)
            : dataType === "BOOL" || dataType === "INT" || dataType === "DINT"
              ? 0
              : 2;
    const decimalPlaces = Number.isInteger(decRaw) && decRaw >= 0 && decRaw <= 6 ? decRaw : 2;
    const sortOrder =
        Number.isInteger(Number(payload.sortOrder)) ? Number(payload.sortOrder) : 200;

    await loadTagCatalog();
    const dup = findTagByAnyKey(canonical);
    if (dup) {
        throw makeHttpError(409, `Duplicate tag key '${canonical}' already exists (${dup.tagName})`);
    }

    const tagKey = sanitizeTagKey(canonical);
    const scaleRawMax =
        payload.scaleRawMax !== undefined && payload.scaleRawMax !== null && payload.scaleRawMax !== ""
            ? Number(payload.scaleRawMax)
            : null;

    const res = await pool.query(
        `INSERT INTO plc_sensor_tags (
            tag_name, tag_key, s7_address, tia_address, data_type, category, unit,
            instrument, description, hmi_logged, display_name, section, enabled,
            simulation_enabled, simulation_address, min_scale, max_scale,
            decimal_places, sort_order, scale_raw_max, is_builtin, updated_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, false, NOW())
         RETURNING *`,
        [
            canonical,
            tagKey,
            addrCheck.s7Address,
            addrCheck.tiaAddress,
            dataType,
            category,
            unit,
            String(payload.instrument || canonical),
            description,
            name,
            section,
            enabled,
            simulationEnabled,
            simAddress || (simulationEnabled ? addrCheck.s7Address : null),
            minScale,
            maxScale,
            decimalPlaces,
            sortOrder,
            scaleRawMax
        ]
    );

    await loadTagCatalog();
    return mapDbRowToTag(res.rows[0]);
};

export const updateDynamicTag = async (keyParam, payload = {}) => {
    await loadTagCatalog();
    const existing = findTagByAnyKey(keyParam);
    if (!existing) {
        throw makeHttpError(404, `Tag '${keyParam}' not found`);
    }

    const dataType =
        payload.dataType !== undefined
            ? normalizeDataType(payload.dataType)
            : existing.dataType;
    if (!SUPPORTED_DATA_TYPES.includes(dataType)) {
        throw makeHttpError(
            400,
            `Unsupported dataType '${dataType}'. Allowed: ${SUPPORTED_DATA_TYPES.join(", ")}`
        );
    }

    let s7Address = existing.s7Address;
    let tiaAddress = existing.tiaAddress;
    if (payload.address !== undefined || payload.s7Address !== undefined) {
        const rawAddr = payload.address ?? payload.s7Address;
        const addrCheck = resolvePlcAddress(rawAddr, dataType);
        if (!addrCheck.valid) {
            throw makeHttpError(400, `Invalid PLC address '${rawAddr}'`);
        }
        s7Address = addrCheck.s7Address;
        tiaAddress = addrCheck.tiaAddress;
    }

    let simAddress = existing.simulationAddress;
    if (payload.simulationAddress !== undefined) {
        if (payload.simulationAddress === null || String(payload.simulationAddress).trim() === "") {
            simAddress = null;
        } else {
            const simCheck = resolvePlcAddress(payload.simulationAddress, dataType);
            if (!simCheck.valid) {
                throw makeHttpError(400, `Invalid simulation address '${payload.simulationAddress}'`);
            }
            simAddress = simCheck.s7Address;
        }
    }

    const name =
        payload.name !== undefined || payload.displayName !== undefined
            ? String(payload.name ?? payload.displayName).trim()
            : existing.name;
    if (!name) {
        throw makeHttpError(400, "Sensor name cannot be empty");
    }

    const category =
        payload.category !== undefined
            ? normalizeCategorySlug(payload.category)
            : existing.category;
    const section =
        payload.section !== undefined
            ? normalizeSectionSlug(payload.section)
            : existing.section;
    const unit = payload.unit !== undefined ? String(payload.unit).trim() : existing.unit;
    const description =
        payload.description !== undefined ? String(payload.description).trim() : existing.description;
    const enabled = payload.enabled !== undefined ? Boolean(payload.enabled) : existing.enabled;
    const simulationEnabled =
        payload.simulationEnabled !== undefined
            ? Boolean(payload.simulationEnabled)
            : existing.simulationEnabled;

    const minScale =
        payload.minScale !== undefined
            ? payload.minScale === null || payload.minScale === ""
                ? null
                : Number(payload.minScale)
            : existing.minScale;
    const maxScale =
        payload.maxScale !== undefined
            ? payload.maxScale === null || payload.maxScale === ""
                ? null
                : Number(payload.maxScale)
            : existing.maxScale;

    if (minScale !== null && !Number.isFinite(minScale)) {
        throw makeHttpError(400, "Min scale must be a valid number");
    }
    if (maxScale !== null && !Number.isFinite(maxScale)) {
        throw makeHttpError(400, "Max scale must be a valid number");
    }
    if (minScale !== null && maxScale !== null && minScale >= maxScale) {
        throw makeHttpError(400, "Min scale must be less than Max scale");
    }

    const decRaw =
        payload.decimalPlaces !== undefined ? Number(payload.decimalPlaces) : existing.decimalPlaces;
    const decimalPlaces = Number.isInteger(decRaw) && decRaw >= 0 && decRaw <= 6 ? decRaw : 2;
    const sortOrder =
        payload.sortOrder !== undefined && Number.isInteger(Number(payload.sortOrder))
            ? Number(payload.sortOrder)
            : existing.sortOrder;

    const res = await pool.query(
        `UPDATE plc_sensor_tags
         SET display_name = $2,
             s7_address = $3,
             tia_address = $4,
             data_type = $5,
             category = $6,
             section = $7,
             unit = $8,
             description = $9,
             enabled = $10,
             simulation_enabled = $11,
             simulation_address = $12,
             min_scale = $13,
             max_scale = $14,
             decimal_places = $15,
             sort_order = $16,
             updated_at = NOW()
         WHERE tag_name = $1
         RETURNING *`,
        [
            existing.tagName,
            name,
            s7Address,
            tiaAddress,
            dataType,
            category,
            section,
            unit,
            description,
            enabled,
            simulationEnabled,
            simAddress,
            minScale,
            maxScale,
            decimalPlaces,
            sortOrder
        ]
    );

    await loadTagCatalog();
    return mapDbRowToTag(res.rows[0]);
};

export const deleteDynamicTag = async (keyParam) => {
    await loadTagCatalog();
    const existing = findTagByAnyKey(keyParam);
    if (!existing) {
        throw makeHttpError(404, `Tag '${keyParam}' not found`);
    }
    if (existing.isBuiltin) {
        throw makeHttpError(
            400,
            `Built-in sensor '${existing.tagName}' cannot be permanently deleted; disable it instead.`
        );
    }

    await pool.query("DELETE FROM plc_sensor_tags WHERE tag_name = $1", [existing.tagName]);
    await loadTagCatalog();
    return { deleted: existing.tagName };
};
