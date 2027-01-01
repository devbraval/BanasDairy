import { Router } from "express";
import {
    deleteTestTelemetry,
    getDynamicTags,
    getEvents,
    getHistory,
    getLiveData,
    getLiveSensorData,
    getSensorHistory,
    getSensorScales,
    getSensorTags,
    getStats,
    getStatus,
    getTagHistory,
    getVariables,
    patchToggleDynamicTag,
    postDynamicTag,
    postReloadTags,
    postTestTelemetry,
    putDynamicTag,
    removeDynamicTag,
    resetSensorScale,
    updateSensorScale
} from "../controllers/plc.controller.js";
import { requireAdminAuth } from "../middleware/auth.middleware.js";
import {
    validateHistoryQuery,
    validateStatsQuery
} from "../middleware/validateQuery.middleware.js";

const router = Router();

router.get("/live", getLiveData);
router.get("/history", validateHistoryQuery, getHistory);
router.get("/stats", validateStatsQuery, getStats);
router.get("/status", getStatus);
router.get("/variables", getVariables);
router.get("/events", getEvents);

/* Dynamic Tag Management & History */
router.get("/tags", getDynamicTags);
router.get("/tags/history", validateHistoryQuery, getTagHistory);
router.post("/tags", requireAdminAuth, postDynamicTag);
router.post("/tags/reload", requireAdminAuth, postReloadTags);
router.put("/tags/:key", requireAdminAuth, putDynamicTag);
router.patch("/tags/:key/toggle", requireAdminAuth, patchToggleDynamicTag);
router.delete("/tags/:key", requireAdminAuth, removeDynamicTag);

/* Sensor compatibility endpoints */
router.get("/sensors/tags", getSensorTags);
router.get("/sensors/live", getLiveSensorData);
router.get("/sensors/history", validateHistoryQuery, getSensorHistory);
router.get("/sensors/scales", getSensorScales);
router.put("/sensors/scales", updateSensorScale);
router.delete("/sensors/scales/:tag", resetSensorScale);
router.post("/test-telemetry", postTestTelemetry);
router.delete("/test-telemetry", deleteTestTelemetry);

export default router;
