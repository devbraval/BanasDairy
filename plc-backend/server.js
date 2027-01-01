import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import env from "./config/env.js";
import { closeDB, connectDB } from "./config/db.js";
import { initializeSchema } from "./config/dbInit.js";
import { getHealth } from "./controllers/plc.controller.js";
import { corsMiddleware } from "./middleware/cors.middleware.js";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware.js";
import configRoutes from "./routes/config.routes.js";
import authRoutes from "./routes/auth.routes.js";
import entriesRoutes from "./routes/entries.routes.js";
import plcRoutes from "./routes/plc.routes.js";
import reportRoutes from "./routes/report.routes.js";
import pollingService from "./services/polling.service.js";
import { closeSocketIO, initSocketIO } from "./services/socket.service.js";

const app = express();
const httpServer = http.createServer(app);

app.use(corsMiddleware);
app.use(express.json({ limit: "2mb" }));

app.get("/health", getHealth);
app.get("/api/health", getHealth);
app.use("/api/auth", authRoutes);
app.use("/api/plc", plcRoutes);
app.use("/api/config", configRoutes);
app.use("/api/entries", entriesRoutes);
app.use("/api/reports", reportRoutes);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const reactDistDir = path.resolve(__dirname, "..", "plc-frontend", "dist");
const reactIndexFile = path.join(reactDistDir, "index.html");

if (fs.existsSync(reactIndexFile)) {
    app.use(express.static(reactDistDir));
    app.use((req, res, next) => {
        if (
            req.method !== "GET" ||
            req.path.startsWith("/api/") ||
            req.path === "/health" ||
            req.path.startsWith("/socket.io")
        ) {
            return next();
        }
        return res.sendFile(reactIndexFile);
    });
} else {
    app.get("/", (_req, res, next) => {
        const target = path.resolve(env.server.frontendFile);
        if (fs.existsSync(target)) {
            return res.sendFile(target);
        }
        return next();
    });
}

app.use(notFoundHandler);
app.use(errorHandler);

initSocketIO(httpServer, () => ({
    live: pollingService.getLiveSnapshot(),
    status: pollingService.getStatusSnapshot()
}));

let isShuttingDown = false;

const shutdown = async (signal) => {
    if (isShuttingDown) {
        return;
    }
    isShuttingDown = true;
    console.log(`\nReceived ${signal}. Starting graceful shutdown...`);

    const forceExitTimer = setTimeout(() => {
        console.error("Graceful shutdown timed out; forcing exit.");
        process.exit(1);
    }, 5000);
    forceExitTimer.unref();

    try {
        await pollingService.stop();
        await closeSocketIO();
        await new Promise((resolve) => {
            if (!httpServer.listening) {
                return resolve();
            }
            httpServer.close(() => resolve());
        });
        await closeDB();
        console.log("Graceful shutdown complete.");
        process.exit(0);
    } catch (error) {
        console.error("Error during graceful shutdown:", error.message);
        process.exit(1);
    }
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("unhandledRejection", (reason) => {
    console.error("Unhandled promise rejection:", reason);
});
process.on("uncaughtException", (error) => {
    console.error("Uncaught exception:", error);
    shutdown("uncaughtException");
});

const startServer = async () => {
    try {
        await connectDB();
        await initializeSchema();
    } catch (error) {
        console.error("Initial PostgreSQL connection/init failed (will retry on operations):", error.message);
    }

    await pollingService.start();

    httpServer.listen(env.server.port, () => {
        console.log(
            `Banas Dairy PLC backend listening on port ${env.server.port} (PLC ${env.plc.host}:${env.plc.port}, tagSource=${env.plc.tagSource})`
        );
    });
};

startServer();
