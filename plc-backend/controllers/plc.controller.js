import { checkDBHealth } from "../config/db.js";
import env from "../config/env.js";
import { CSV_SENSOR_TAGS } from "../config/csvTagLoader.js";
import { getActivePlcVariables } from "../config/plc.js";
import { PLC_VARIABLES } from "../config/plcVariables.js";
import pollingService from "../services/polling.service.js";
import {
    getHistoricalReadings,
    getHistoricalSensorReadings,
    getReadingStatistics,
    getRecentPlcEvents,
    getSensorTagsCatalog
} from "../services/readingStorage.service.js";

export const getHealth = async (_req, res, next) => {
    try {
        const dbHealth = await checkDBHealth();
        const status = pollingService.getStatusSnapshot();
        const healthy = dbHealth.connected && status.plc.connected;

        res.status(healthy ? 200 : 503).json({
            success: healthy,
            status: healthy ? "ok" : "degraded",
            uptimeSeconds: Math.floor(process.uptime()),
            timestamp: new Date().toISOString(),
            plcConnected: status.plc.connected,
            dbConnected: dbHealth.connected
        });
    } catch (error) {
        next(error);
    }
};

export const getLiveData = (_req, res) => {
    const live = pollingService.getLiveSnapshot();
    const status = pollingService.getStatusSnapshot();

    if (!live) {
        return res.status(503).json({
            success: false,
            error: "No valid PLC reading available yet",
            plcConnected: status.plc.connected,
            plcState: status.plc.state
        });
    }

    return res.status(200).json({
        success: true,
        data: live,
        plcConnected: status.plc.connected
    });
};

export const getHistory = async (req, res, next) => {
    try {
        const result = await getHistoricalReadings(req.validatedQuery);

        res.status(200).json({
            success: true,
            data: result.rows,
            pagination: {
                total: result.total,
                limit: result.limit,
                offset: result.offset
            }
        });
    } catch (error) {
        next(error);
    }
};

export const getStats = async (req, res, next) => {
    try {
        const stats = await getReadingStatistics(req.validatedQuery);

        res.status(200).json({
            success: true,
            data: stats
        });
    } catch (error) {
        next(error);
    }
};

export const getStatus = async (_req, res, next) => {
    try {
        const dbHealth = await checkDBHealth();
        const status = pollingService.getStatusSnapshot();
        status.database.connected = dbHealth.connected;
        if (!dbHealth.connected && dbHealth.error) {
            status.database.lastError = dbHealth.error;
        }

        res.status(200).json({
            success: true,
            data: status
        });
    } catch (error) {
        next(error);
    }
};

export const getVariables = (_req, res) => {
    res.status(200).json({
        success: true,
        tagSource: env.plc.tagSource,
        data: env.plc.tagSource === "legacy" ? PLC_VARIABLES : getActivePlcVariables(),
        sensorsCount: CSV_SENSOR_TAGS.length,
        sensors: CSV_SENSOR_TAGS
    });
};

export const getSensorTags = async (_req, res, next) => {
    try {
        const rows = await getSensorTagsCatalog();
        res.status(200).json({ success: true, data: rows });
    } catch (error) {
        next(error);
    }
};

export const getLiveSensorData = (_req, res) => {
    const snapshot = pollingService.latestSensorSnapshot;
    const status = pollingService.getStatusSnapshot();
    if (!snapshot) {
        return res.status(503).json({
            success: false,
            error: "No valid CSV sensor reading available yet",
            plcConnected: status.plc.connected
        });
    }
    return res.status(200).json({
        success: true,
        data: snapshot,
        plcConnected: status.plc.connected
    });
};

export const getSensorHistory = async (req, res, next) => {
    try {
        const result = await getHistoricalSensorReadings(req.validatedQuery);
        res.status(200).json({
            success: true,
            data: result.rows,
            pagination: {
                total: result.total,
                limit: result.limit,
                offset: result.offset
            }
        });
    } catch (error) {
        next(error);
    }
};

export const getEvents = async (req, res, next) => {
    try {
        const limitRaw = req.query.limit !== undefined ? Number(req.query.limit) : 50;
        const limit = Number.isInteger(limitRaw) && limitRaw > 0 && limitRaw <= 500 ? limitRaw : 50;
        const data = await getRecentPlcEvents({ limit });
        res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

export const postTestTelemetry = (req, res) => {
    const body = req.body || {};
    const temp = Number(body.Temperature);
    const pres = Number(body.Pressure);
    if (!Number.isFinite(temp) || !Number.isFinite(pres) || typeof body.MotorStatus !== "boolean") {
        return res.status(400).json({
            success: false,
            error: "Temperature (number), Pressure (number) and MotorStatus (boolean) are required"
        });
    }
    const snapshot = pollingService.setTestTelemetry(body, body.ttlMs);
    return res.status(200).json({ success: true, data: snapshot });
};

export const deleteTestTelemetry = (_req, res) => {
    pollingService.clearTestTelemetry();
    return res.status(200).json({ success: true });
};
