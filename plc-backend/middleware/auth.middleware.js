import crypto from "node:crypto";
import env from "../config/env.js";

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString("hex");

const getSigningSecret = () => env.auth.tokenSecret || EPHEMERAL_SECRET;

export const issueAdminToken = (username) => {
    const now = Date.now();
    const payload = {
        sub: username,
        role: "admin",
        iat: now,
        exp: now + env.auth.tokenTtlMs
    };
    const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const sig = crypto
        .createHmac("sha256", getSigningSecret())
        .update(encoded)
        .digest("base64url");
    return {
        token: `${encoded}.${sig}`,
        expiresAt: new Date(payload.exp).toISOString(),
        user: { username: payload.sub, role: payload.role }
    };
};

export const verifyAdminToken = (token) => {
    if (!token || typeof token !== "string") return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;

    const [encoded, sig] = parts;
    const expectedSig = crypto
        .createHmac("sha256", getSigningSecret())
        .update(encoded)
        .digest("base64url");

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return null;
    }

    try {
        const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
        if (!payload || payload.role !== "admin" || !payload.exp || Date.now() > payload.exp) {
            return null;
        }
        return payload;
    } catch {
        return null;
    }
};

export const verifyAdminCredentials = (username, password) => {
    if (!env.auth.adminPassword) {
        return false;
    }
    const uOk = String(username || "").trim() === env.auth.adminUsername;
    if (!uOk) return false;

    const provided = Buffer.from(String(password || ""));
    const expected = Buffer.from(String(env.auth.adminPassword));
    if (provided.length !== expected.length) return false;
    return crypto.timingSafeEqual(provided, expected);
};

export const extractBearerToken = (req) => {
    const authHeader = req.headers?.authorization || "";
    if (/^Bearer\s+/i.test(authHeader)) {
        return authHeader.replace(/^Bearer\s+/i, "").trim();
    }
    return null;
};

export const requireAdminAuth = (req, res, next) => {
    const token = extractBearerToken(req);
    const payload = verifyAdminToken(token);
    if (!payload) {
        return res.status(401).json({
            success: false,
            error: "Admin authentication required to manage PLC tags"
        });
    }
    req.adminUser = { username: payload.sub, role: payload.role };
    return next();
};
