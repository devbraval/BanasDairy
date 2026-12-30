import { Router } from "express";
import {
    getEntries,
    getQuickEntries,
    postEntries,
    postQuickEntry,
    putEntry,
    removeAllEntries,
    removeAllQuickEntries,
    removeEntry,
    removeQuickEntry
} from "../controllers/entries.controller.js";

const router = Router();

router.get("/quick", getQuickEntries);
router.post("/quick", postQuickEntry);
router.delete("/quick/:id", removeQuickEntry);
router.delete("/quick", removeAllQuickEntries);

router.get("/", getEntries);
router.post("/", postEntries);
router.put("/:id", putEntry);
router.delete("/:id", removeEntry);
router.delete("/", removeAllEntries);

export default router;
