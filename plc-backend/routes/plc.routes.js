import { Router } from "express";
import {
    deleteTestTelemetry,
    getEvents,
    getHistory,
    getLiveData,
    getLiveSensorData,
    getSensorHistory,
    getSensorScales,
    getSensorTags,
    getStats,
    getStatus,
    getVariables,
    postTestTelemetry,
    resetSensorScale,
    updateSensorScale
} from "../controllers/plc.controller.js";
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
router.get("/sensors/tags", getSensorTags);
router.get("/sensors/live", getLiveSensorData);
router.get("/sensors/history", validateHistoryQuery, getSensorHistory);
router.get("/sensors/scales", getSensorScales);
router.put("/sensors/scales", updateSensorScale);
router.delete("/sensors/scales/:tag", resetSensorScale);
router.post("/test-telemetry", postTestTelemetry);
router.delete("/test-telemetry", deleteTestTelemetry);

export default router;
