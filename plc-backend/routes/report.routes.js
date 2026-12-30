import { Router } from "express";
import { fetchDayReport } from "../controllers/report.controller.js";

const router = Router();

router.get("/day", fetchDayReport);

export default router;
