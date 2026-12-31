import plc, {
    PLC_VARIABLES,
    connectPLC,
    disconnectPLC,
    isPLCConnected,
    getPLCConnectionState
} from "../config/plc.js";
import { buildCsvSensorSnapshot } from "../config/csvTagLoader.js";
import env from "../config/env.js";

/**
 * Reads all configured PLC tags with connection and timeout guards.
 * Tolerates partial 'BAD' items when reading large multi-sensor CSV tag tables
 * so one unmapped tag does not drop all other healthy sensor readings.
 */
export const readPLCData = () => {
    return new Promise((resolve, reject) => {
        if (!isPLCConnected()) {
            return reject(new Error("PLC is not connected"));
        }

        let settled = false;
        const safetyTimeoutMs = env.plc.readTimeoutMs + 3000;

        const timer = setTimeout(() => {
            if (!settled) {
                settled = true;
                reject(new Error(`PLC read timed out after ${safetyTimeoutMs} ms`));
            }
        }, safetyTimeoutMs);

        plc.readAllItems((error, values) => {
            clearTimeout(timer);
            if (settled) {
                return;
            }
            settled = true;

            const hasObject = values && typeof values === "object" && Object.keys(values).length > 0;
            if (!hasObject) {
                return reject(new Error("Failed to read PLC data"));
            }

            const allBad = Object.values(values).every(
                (v) => typeof v === "string" && v.startsWith("BAD")
            );
            if (allBad || (error && env.plc.tagSource === "legacy")) {
                return reject(new Error("Failed to read PLC data (all tags returned BAD quality)"));
            }

            resolve(values);
        });
    });
};

/**
 * Validates raw nodes7 tag values against the declarative PLC_VARIABLES schema.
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

/**
 * Validates and normalizes CSV PLC sensor tags and derives summary metrics.
 */
export const validateCsvSensorData = (rawValues, scaleOverrides = {}) => {
    if (!rawValues || typeof rawValues !== "object") {
        return {
            valid: false,
            snapshot: null,
            derivedLegacy: null,
            errors: ["PLC sensor payload is empty or not an object"]
        };
    }

    const snapshot = buildCsvSensorSnapshot(rawValues, scaleOverrides);
    if (snapshot.summary.validCount === 0) {
        return {
            valid: false,
            snapshot,
            derivedLegacy: null,
            errors: ["No valid CSV sensor tags received from PLC"]
        };
    }

    const v = snapshot.values;
    const s = snapshot.scaled;

    // Derive core plant summary from CSV sensors for backwards-compatible dashboards/reports
    const derivedTemp =
        s.tt_05_c ?? s.tt_06_c ?? s.tt_07_c ?? s.tt_01_c ??
        (typeof rawValues.Temperature === "number" ? rawValues.Temperature : 0);
    const derivedPressure =
        s.pt_05_bar ?? s.pt_09_bar ?? s.pt_10_bar ?? s.pt_01_bar ??
        (typeof rawValues.Pressure === "number" ? rawValues.Pressure : 0);
    const powerKw = v.kw_active_power ?? v.kw ?? 0;
    const steamFlow = v.ft1_sai ?? 0;
    const derivedMotor =
        typeof rawValues.MotorStatus === "boolean"
            ? rawValues.MotorStatus
            : powerKw > 1 || steamFlow > 1 || (v.ft8_sai ?? 0) > 0.05;

    return {
        valid: true,
        snapshot,
        derivedLegacy: {
            Temperature: +Number(derivedTemp).toFixed(2),
            Pressure: +Number(derivedPressure).toFixed(2),
            MotorStatus: Boolean(derivedMotor)
        },
        errors: []
    };
};

export {
    connectPLC,
    disconnectPLC,
    isPLCConnected,
    getPLCConnectionState
};
