import { Router } from "express";
import env from "../config/env.js";
import {
    extractBearerToken,
    issueAdminToken,
    verifyAdminCredentials,
    verifyAdminToken
} from "../middleware/auth.middleware.js";

const router = Router();

router.post("/login", (req, res) => {
    const { username, password } = req.body || {};
    if (!env.auth.adminPassword) {
        return res.status(503).json({
            success: false,
            error: "Admin login is not configured on the server (ADMIN_PASSWORD missing in .env)"
        });
    }
    if (!verifyAdminCredentials(username, password)) {
        return res.status(401).json({
            success: false,
            error: "Invalid admin username or password"
        });
    }
    const session = issueAdminToken(String(username).trim());
    return res.status(200).json({
        success: true,
        ...session
    });
});

router.get("/me", (req, res) => {
    const token = extractBearerToken(req);
    const payload = verifyAdminToken(token);
    if (!payload) {
        return res.status(200).json({
            success: true,
            authenticated: false,
            user: null
        });
    }
    return res.status(200).json({
        success: true,
        authenticated: true,
        user: { username: payload.sub, role: payload.role },
        expiresAt: new Date(payload.exp).toISOString()
    });
});

export default router;
