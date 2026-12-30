import { Router } from "express";
import {
    getConfig,
    getItems,
    getRates,
    getRules,
    getShifts,
    getUnits,
    patchPrimaryRule,
    postItem,
    postRestoreItems,
    postRule,
    postShift,
    postUnit,
    putItem,
    putRate,
    putRule,
    putShift,
    putShiftsBulk,
    putUnit,
    removeItem,
    removeRule,
    removeShift,
    removeUnit
} from "../controllers/config.controller.js";

const router = Router();

router.get("/", getConfig);

router.get("/items", getItems);
router.post("/items", postItem);
router.post("/items/restore", postRestoreItems);
router.put("/items/:id", putItem);
router.delete("/items/:id", removeItem);

router.get("/rules", getRules);
router.post("/rules", postRule);
router.put("/rules/:id", putRule);
router.patch("/rules/:id/primary", patchPrimaryRule);
router.delete("/rules/:id", removeRule);

router.get("/shifts", getShifts);
router.post("/shifts", postShift);
router.put("/shifts", putShiftsBulk);
router.put("/shifts/:id", putShift);
router.delete("/shifts/:id", removeShift);

router.get("/units", getUnits);
router.post("/units", postUnit);
router.put("/units/:id", putUnit);
router.delete("/units/:id", removeUnit);

router.get("/rates", getRates);
router.put("/rates/:key", putRate);

export default router;
