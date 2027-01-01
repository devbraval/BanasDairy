import dotenv from "dotenv";

dotenv.config();

const parsePositiveInt = (value, fallback, min = 1) => {
    if (value === undefined || value === null || value === "") {
        return fallback;
    }
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < min) {
        throw new Error(`Invalid integer environment configuration: ${value}`);
    }
    return parsed;
};

const parseBoolean = (value, fallback = false) => {
    if (value === undefined || value === null || value === "") {
        return fallback;
    }
    return String(value).toLowerCase() === "true";
};

const env = {
    server: {
        port: parsePositiveInt(process.env.PORT, 5000, 1),
        corsOrigin: process.env.CORS_ORIGIN || "*",
        nodeEnv: process.env.NODE_ENV || "development",
        frontendFile:
            process.env.FRONTEND_FILE ||
            "C:\\Users\\DELL\\Downloads\\Banas-Potato-3D-Digital-Twin-v34.html"
    },
    auth: {
        adminUsername: process.env.ADMIN_USERNAME || "admin",
        adminPassword: process.env.ADMIN_PASSWORD || "",
        tokenSecret: process.env.AUTH_SECRET || "",
        tokenTtlMs: parsePositiveInt(process.env.AUTH_TOKEN_TTL_MS, 12 * 60 * 60 * 1000, 60000)
    },
    plc: {
        host: process.env.PLC_IP,
        port: parsePositiveInt(process.env.PLC_PORT, 102, 1),
        rack: parsePositiveInt(process.env.PLC_RACK, 0, 0),
        slot: parsePositiveInt(process.env.PLC_SLOT, 1, 0),
        pollIntervalMs: parsePositiveInt(process.env.PLC_POLL_INTERVAL_MS, 1000, 100),
        readTimeoutMs: parsePositiveInt(process.env.PLC_READ_TIMEOUT_MS, 2000, 500),
        reconnectIntervalMs: parsePositiveInt(process.env.PLC_RECONNECT_INTERVAL_MS, 5000, 500),
        staleThresholdMs: parsePositiveInt(process.env.PLC_STALE_THRESHOLD_MS, 5000, 1000),
        mockStateUrl: process.env.MOCK_PLC_STATE_URL || "",
        tagSource: (process.env.PLC_TAG_SOURCE || "sensors").toLowerCase()
    },
    db: {
        host: process.env.DB_HOST,
        port: parsePositiveInt(process.env.DB_PORT, 5432, 1),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        logIntervalMs: parsePositiveInt(process.env.DB_LOG_INTERVAL_MS, 1000, 100),
        logOnChangeOnly: parseBoolean(process.env.DB_LOG_ON_CHANGE_ONLY, false)
    }
};

export default env;
