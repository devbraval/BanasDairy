import { checkDBHealth } from "../config/db.js";
import env from "../config/env.js";
import { getActivePlcVariables } from "../config/plc.js";
import { PLC_VARIABLES } from "../config/plcVariables.js";
import pollingService from "../services/polling.service.js";
import {
    createDynamicTag,
    deleteDynamicTag,
    DEFAULT_SECTIONS,
    getTagCatalogForMode,
    getTagCatalogSync,
    loadTagCatalog,
    SUPPORTED_DATA_TYPES,
    updateDynamicTag
} from "../services/sensorConfig.service.js";
import {
    deleteSensorScaleOverride,
    getHistoricalReadings,
    getHistoricalSensorReadings,
    getHistoricalTagReadings,
    getReadingStatistics,
    getRecentPlcEvents,
    getSensorScaleOverrides,
    getSensorTagsCatalog,
    upsertSensorScaleOverride
} from "../services/readingStorage.service.js";
import { emitSyncEvent } from "../services/socket.service.js";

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
    const allTags = getTagCatalogSync();
    res.status(200).json({
        success: true,
        tagSource: env.plc.tagSource,
        data: env.plc.tagSource === "legacy" ? PLC_VARIABLES : getActivePlcVariables(),
        sensorsCount: allTags.length,
        sensors: allTags
    });
};

export const getDynamicTags = async (_req, res, next) => {
    try {
        await loadTagCatalog();
        const catalog = getTagCatalogForMode(env.plc.tagSource);
        res.status(200).json({
            success: true,
            tagSource: env.plc.tagSource,
            data: catalog,
            sections: DEFAULT_SECTIONS,
            dataTypes: SUPPORTED_DATA_TYPES
        });
    } catch (error) {
        next(error);
    }
};

export const postDynamicTag = async (req, res, next) => {
    try {
        const created = await createDynamicTag(req.body);
        const catalog = await pollingService.reloadTags();
        res.status(201).json({ success: true, data: created, catalog });
    } catch (error) {
        next(error);
    }
};

export const putDynamicTag = async (req, res, next) => {
    try {
        const updated = await updateDynamicTag(req.params.key, req.body);
        const catalog = await pollingService.reloadTags();
        res.status(200).json({ success: true, data: updated, catalog });
    } catch (error) {
        next(error);
    }
};

export const patchToggleDynamicTag = async (req, res, next) => {
    try {
        const patch = {};
        if (req.body?.enabled !== undefined) patch.enabled = Boolean(req.body.enabled);
        if (req.body?.simulationEnabled !== undefined) {
            patch.simulationEnabled = Boolean(req.body.simulationEnabled);
        }
        const updated = await updateDynamicTag(req.params.key, patch);
        const catalog = await pollingService.reloadTags();
        res.status(200).json({ success: true, data: updated, catalog });
    } catch (error) {
        next(error);
    }
};

export const removeDynamicTag = async (req, res, next) => {
    try {
        const result = await deleteDynamicTag(req.params.key);
        const catalog = await pollingService.reloadTags();
        res.status(200).json({ success: true, data: result, catalog });
    } catch (error) {
        next(error);
    }
};

export const postReloadTags = async (_req, res, next) => {
    try {
        const catalog = await pollingService.reloadTags();
        res.status(200).json({
            success: true,
            tagSource: env.plc.tagSource,
            data: catalog
        });
    } catch (error) {
        next(error);
    }
};

export const getTagHistory = async (req, res, next) => {
    try {
        const tagKey = req.query.tagKey ? String(req.query.tagKey) : null;
        const result = await getHistoricalTagReadings({
            ...(req.validatedQuery || {}),
            tagKey
        });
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

export const getSensorScales = async (_req, res, next) => {
    try {
        const data = await getSensorScaleOverrides();
        res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

export const updateSensorScale = async (req, res, next) => {
    try {
        const rawTag = String(req.body?.tag || "").trim().toUpperCase().replace("-", "_");
        if (!rawTag) {
            return res.status(400).json({ success: false, error: "Sensor tag is required" });
        }

        const rawMin = req.body?.minScale;
        const rawMax = req.body?.maxScale;
        const minScale =
            rawMin === "" || rawMin === null || rawMin === undefined ? null : Number(rawMin);
        const maxScale =
            rawMax === "" || rawMax === null || rawMax === undefined ? null : Number(rawMax);

        if (minScale !== null && !Number.isFinite(minScale)) {
            return res.status(400).json({ success: false, error: "Min scale must be a valid number" });
        }
        if (maxScale !== null && !Number.isFinite(maxScale)) {
            return res.status(400).json({ success: false, error: "Max scale must be a valid number" });
        }
        if (minScale !== null && maxScale !== null && minScale >= maxScale) {
            return res.status(400).json({ success: false, error: "Min scale must be less than Max scale" });
        }

        const data =
            minScale === null && maxScale === null
                ? await deleteSensorScaleOverride(rawTag)
                : await upsertSensorScaleOverride({ tag: rawTag, minScale, maxScale });

        await pollingService.refreshScaleOverrides();
        emitSyncEvent("sensorScales:updated", data);

        return res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

export const resetSensorScale = async (req, res, next) => {
    try {
        const rawTag = String(req.params?.tag || "").trim().toUpperCase().replace("-", "_");
        if (!rawTag) {
            return res.status(400).json({ success: false, error: "Sensor tag is required" });
        }
        const data = await deleteSensorScaleOverride(rawTag);
        await pollingService.refreshScaleOverrides();
        emitSyncEvent("sensorScales:updated", data);
        return res.status(200).json({ success: true, data });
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
