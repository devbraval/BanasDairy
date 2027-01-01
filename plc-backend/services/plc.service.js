import {
    PLC_VARIABLES,
    connectPLC,
    disconnectPLC,
    getPLCClient,
    getPLCConnectionState,
    isPLCConnected
} from "../config/plc.js";
import { canonicalizeTagKey, computeAnalogScaled } from "../config/csvTagLoader.js";
import { getActivePollingTags } from "./sensorConfig.service.js";
import env from "../config/env.js";

let readInProgress = null;

/**
 * Reads all active PLC tags with single-flight, connection, and timeout guards.
 * Prevents overlapping S7 read requests on the socket.
 */
export const readPLCData = () => {
    if (readInProgress) {
        return readInProgress;
    }

    readInProgress = new Promise((resolve, reject) => {
        const client = getPLCClient();
        if (!isPLCConnected() || client?.resetPending) {
            return reject(new Error("PLC is not connected"));
        }
        if (typeof client.isReading === "function" && client.isReading()) {
            return reject(new Error("PLC read already in progress in nodes7"));
        }

        let settled = false;
        const safetyTimeoutMs = env.plc.readTimeoutMs + 1500;

        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                reject(new Error(`PLC read timed out after ${safetyTimeoutMs} ms`));
            }
        }, safetyTimeoutMs);

        try {
            client.readAllItems((error, values) => {
                clearTimeout(timer);
                if (settled) {
                    return;
                }
                settled = true;

                if (client.resetPending) {
                    return reject(new Error("PLC connection reset during read (ECONNRESET/timeout)"));
                }

                const hasObject =
                    values && typeof values === "object" && Object.keys(values).length > 0;
                if (!hasObject) {
                    return reject(new Error("Failed to read PLC data (empty response)"));
                }

                const allBad = Object.values(values).every(
                    (v) =>
                        v === undefined ||
                        v === null ||
                        (typeof v === "string" && v.startsWith("BAD"))
                );
                if (allBad || (error && env.plc.tagSource === "legacy")) {
                    return reject(
                        new Error("Failed to read PLC data (all tags returned BAD quality)")
                    );
                }

                resolve(values);
            });
        } catch (err) {
            clearTimeout(timer);
            if (!settled) {
                settled = true;
                reject(err instanceof Error ? err : new Error(String(err)));
            }
        }
    }).finally(() => {
        readInProgress = null;
    });

    return readInProgress;
};

/**
 * Validates raw nodes7 tag values against the declarative PLC_VARIABLES schema (legacy mode).
 */
export const validatePLCData = (rawValues) => {
    if (!rawValues || typeof rawValues !== "object") {
        return {
            valid: false,
            data: null,
            errors: ["PLC payload is empty or not an object"]
        };
    }

    const sanitized = {};
    const errors = [];

    for (const [tag, rules] of Object.entries(PLC_VARIABLES)) {
        const value = rawValues[tag];

        if (value === undefined || value === null) {
            if (rules.required) {
                errors.push(`Missing required tag: ${tag}`);
            }
            continue;
        }

        if (typeof value === "string" && value.startsWith("BAD")) {
            errors.push(`Bad quality value for ${tag}: ${value}`);
            continue;
        }

        if (rules.type === "number") {
            if (typeof value !== "number" || !Number.isFinite(value)) {
                errors.push(`Invalid numeric value for ${tag}: ${String(value)}`);
                continue;
            }
            if (typeof rules.min === "number" && value < rules.min) {
                errors.push(`${tag} (${value}) is below minimum (${rules.min})`);
                continue;
            }
            if (typeof rules.max === "number" && value > rules.max) {
                errors.push(`${tag} (${value}) exceeds maximum (${rules.max})`);
                continue;
            }
            sanitized[tag] = value;
        } else if (rules.type === "boolean") {
            if (typeof value !== "boolean") {
                errors.push(`Invalid boolean value for ${tag}: ${String(value)}`);
                continue;
            }
            sanitized[tag] = value;
        } else {
            sanitized[tag] = value;
        }
    }

    return {
        valid: errors.length === 0,
        data: errors.length === 0 ? sanitized : null,
        errors
    };
};

const lookupRawValue = (rawValues, tag) => {
    if (rawValues[tag.canonicalKey] !== undefined) return rawValues[tag.canonicalKey];
    if (rawValues[tag.tagName] !== undefined) return rawValues[tag.tagName];
    if (rawValues[tag.tagKey] !== undefined) return rawValues[tag.tagKey];
    return undefined;
};

/**
 * Dynamically validates all enabled tags from `sensorConfig.service` according to their
 * configured dataType, scaling, unit, category and section.
 * Never replaces failed/BAD readings with fake or zero values.
 */
export const validateDynamicTagReadings = (
    rawValues,
    scaleOverrides = {},
    tagSource = env.plc.tagSource,
    activeTagsOverride = null
) => {
    if (!rawValues || typeof rawValues !== "object") {
        return {
            valid: false,
            readings: {},
            snapshot: null,
            derivedLegacy: null,
            errors: ["PLC payload is empty or not an object"]
        };
    }

    const activeTags = activeTagsOverride || getActivePollingTags(tagSource);
    const mode = String(tagSource || "sensors").toLowerCase();
    const isSimulation = mode === "simulation";

    const cleanValues = {};
    const scaled = {};
    const faults = {};
    const scaling = {};
    const badTags = [];
    const errors = [];
    const readings = {};

    // First pass: capture any SCL/SCH and FLT helper tags from rawValues
    const rawNumLookup = {};
    const rawFaultLookup = {};
    for (const t of activeTags) {
        const raw = lookupRawValue(rawValues, t);
        if (raw === undefined || raw === null || (typeof raw === "string" && raw.startsWith("BAD"))) {
            continue;
        }
        if (t.category === "scaling" && typeof raw === "number" && Number.isFinite(raw)) {
            const rounded = +raw.toFixed(3);
            rawNumLookup[t.canonicalKey] = rounded;
            scaling[t.tagName] = rounded;
            scaling[t.canonicalKey] = rounded;
        }
        if (t.category === "fault") {
            const flt = Boolean(raw);
            rawFaultLookup[t.canonicalKey] = flt;
            faults[t.tagName] = flt;
            faults[t.canonicalKey] = flt;
        }
    }

    // Second pass: evaluate every active tag dynamically
    for (const t of activeTags) {
        const raw = lookupRawValue(rawValues, t);
        const dt = String(t.dataType || "REAL").toUpperCase();
        const isBadOrMissing =
            raw === undefined ||
            raw === null ||
            (typeof raw === "string" && raw.startsWith("BAD"));

        const baseInst = canonicalizeTagKey(t.instrument || t.tagName);
        const fltKey = `${baseInst}_FLT`;
        const sclKey = `${baseInst}SCL`;
        const schKey = `${baseInst}SCH`;

        const isFault = Boolean(rawFaultLookup[fltKey]);
        const ov =
            scaleOverrides[t.canonicalKey] ||
            scaleOverrides[baseInst] ||
            scaleOverrides[t.canonicalKey.replace("_", "-")] ||
            null;

        const plcScl = rawNumLookup[sclKey];
        const plcSch = rawNumLookup[schKey];
        const minLimit =
            ov && typeof ov.minScale === "number" && Number.isFinite(ov.minScale)
                ? ov.minScale
                : typeof plcScl === "number"
                  ? plcScl
                  : t.minScale;
        const maxLimit =
            ov && typeof ov.maxScale === "number" && Number.isFinite(ov.maxScale)
                ? ov.maxScale
                : typeof plcSch === "number"
                  ? plcSch
                  : t.maxScale;

        if (typeof minLimit === "number" && Number.isFinite(minLimit)) {
            scaling[`${baseInst}SCL`] = minLimit;
            scaling[`${t.canonicalKey}SCL`] = minLimit;
        }
        if (typeof maxLimit === "number" && Number.isFinite(maxLimit)) {
            scaling[`${baseInst}SCH`] = maxLimit;
            scaling[`${t.canonicalKey}SCH`] = maxLimit;
        }

        let quality = "BAD";
        let typedVal = null;
        let rawNumericOrBool = null;

        if (!isBadOrMissing) {
            if (dt === "BOOL") {
                if (typeof raw === "boolean") {
                    quality = "GOOD";
                    typedVal = raw;
                    rawNumericOrBool = raw;
                }
            } else if (dt === "STRING") {
                quality = "GOOD";
                typedVal = String(raw);
                rawNumericOrBool = typedVal;
            } else if (typeof raw === "number" && Number.isFinite(raw)) {
                rawNumericOrBool =
                    dt === "REAL" ? +raw.toFixed(Math.max(3, t.decimalPlaces ?? 2)) : raw;

                // Raw Siemens Int analog count (0..27648) scaling when not simulation engineering units
                if (
                    !isSimulation &&
                    t.scaleRawMax &&
                    typeof plcScl === "number" &&
                    typeof plcSch === "number" &&
                    plcSch > plcScl
                ) {
                    const eng = computeAnalogScaled(raw, plcScl, plcSch);
                    if (eng !== null) {
                        typedVal = eng;
                        quality = "GOOD";
                    }
                } else {
                    const dec = t.decimalPlaces ?? 2;
                    typedVal = Number.isInteger(raw) && dec === 0 ? raw : +raw.toFixed(Math.max(dec, 2));
                    quality = "GOOD";
                }
            }
        }

        if (quality !== "GOOD") {
            badTags.push(t.canonicalKey);
            errors.push(`Invalid/BAD reading for ${t.canonicalKey}`);
        } else {
            cleanValues[t.tagKey] = rawNumericOrBool;
            if (/^TT_\d+$/i.test(t.canonicalKey)) {
                scaled[`${t.canonicalKey.toLowerCase()}_c`] = typedVal;
            } else if (/^PT_\d+$/i.test(t.canonicalKey)) {
                scaled[`${t.canonicalKey.toLowerCase()}_bar`] = typedVal;
            }
        }

        let status = "ok";
        if (quality !== "GOOD") {
            status = "bad_quality";
        } else if (isFault) {
            status = "fault";
        } else if (typeof typedVal === "number") {
            if (typeof minLimit === "number" && typedVal < minLimit) {
                status = "below_min";
            } else if (typeof maxLimit === "number" && typedVal > maxLimit) {
                status = "above_max";
            } else if (
                typeof minLimit === "number" &&
                typeof maxLimit === "number" &&
                maxLimit > minLimit
            ) {
                const pct = ((typedVal - minLimit) / (maxLimit - minLimit)) * 100;
                if (pct >= 85 || pct <= 10) status = "near_limit";
            }
        }

        readings[t.canonicalKey] = {
            key: t.canonicalKey,
            tagName: t.tagName,
            tagKey: t.tagKey,
            name: t.name,
            address: t.effectiveAddress || t.address,
            category: t.category,
            section: t.section,
            unit: t.unit || "",
            dataType: dt,
            decimalPlaces: t.decimalPlaces ?? 2,
            value: quality === "GOOD" ? typedVal : null,
            rawValue: quality === "GOOD" ? rawNumericOrBool : null,
            quality,
            fault: isFault,
            min: typeof minLimit === "number" ? minLimit : null,
            max: typeof maxLimit === "number" ? maxLimit : null,
            status
        };
    }

    const validCount = Object.values(readings).filter((r) => r.quality === "GOOD").length;

    const snapshot = {
        values: cleanValues,
        scaled,
        faults,
        scaling,
        readings,
        summary: {
            totalConfigured: activeTags.length,
            validCount,
            badCount: badTags.length,
            badTags
        }
    };

    if (validCount === 0) {
        return {
            valid: false,
            readings,
            snapshot,
            derivedLegacy: null,
            errors: errors.length ? errors : ["No valid PLC sensor readings received"]
        };
    }

    // Legacy summary fields ONLY when actual verified tags exist in full production/both mode
    let derivedLegacy = null;
    if (!isSimulation) {
        const tempVal =
            readings.TT_05?.value ??
            readings.TT_06?.value ??
            readings.TT_07?.value ??
            readings.TT_01?.value ??
            (typeof rawValues.Temperature === "number" ? rawValues.Temperature : null);
        const pressVal =
            readings.PT_05?.value ??
            readings.PT_09?.value ??
            readings.PT_10?.value ??
            readings.PT_01?.value ??
            (typeof rawValues.Pressure === "number" ? rawValues.Pressure : null);
        const kwVal = readings.KW_ACTIVE_POWER?.value ?? readings.KW?.value ?? null;
        const steamFlow = readings.FT1_SAI?.value ?? null;
        const oilFlow = readings.FT8_SAI?.value ?? null;

        if (tempVal !== null && pressVal !== null) {
            const motorStatus =
                typeof rawValues.MotorStatus === "boolean"
                    ? rawValues.MotorStatus
                    : (kwVal !== null && kwVal > 1) ||
                      (steamFlow !== null && steamFlow > 1) ||
                      (oilFlow !== null && oilFlow > 0.05);
            derivedLegacy = {
                Temperature: +Number(tempVal).toFixed(2),
                Pressure: +Number(pressVal).toFixed(2),
                MotorStatus: Boolean(motorStatus)
            };
        }
    }

    return {
        valid: true,
        readings,
        snapshot,
        derivedLegacy,
        errors
    };
};

// Backwards-compatible exports for any existing callers/tests
export const validateSimulationData = (rawValues, scaleOverrides = {}) => {
    const res = validateDynamicTagReadings(rawValues, scaleOverrides, "simulation");
    if (!res.valid) {
        return { valid: false, snapshot: res.snapshot, data: null, errors: res.errors };
    }
    const simData = { tagSource: "simulation" };
    for (const [k, r] of Object.entries(res.readings)) {
        if (r.quality === "GOOD") simData[k] = r.value;
    }
    return { valid: true, snapshot: res.snapshot, data: simData, errors: res.errors };
};

export const validateCsvSensorData = (rawValues, scaleOverrides = {}) => {
    const res = validateDynamicTagReadings(rawValues, scaleOverrides, "sensors");
    return {
        valid: res.valid,
        snapshot: res.snapshot,
        derivedLegacy: res.derivedLegacy,
        errors: res.errors
    };
};

export {
    connectPLC,
    disconnectPLC,
    isPLCConnected,
    getPLCConnectionState
};
