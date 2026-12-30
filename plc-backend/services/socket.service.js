import { Server } from "socket.io";
import env from "../config/env.js";

let io = null;

export const initSocketIO = (httpServer, getInitialSnapshot) => {
    io = new Server(httpServer, {
        cors: {
            origin: env.server.corsOrigin,
            methods: ["GET", "POST", "PUT", "PATCH", "DELETE"]
        }
    });

    io.on("connection", (socket) => {
        console.log(`Socket.IO client connected: ${socket.id}`);

        if (typeof getInitialSnapshot === "function") {
            const snapshot = getInitialSnapshot();
            if (snapshot.status) {
                socket.emit("plc:status", snapshot.status);
            }
            if (snapshot.live) {
                socket.emit("plc:data", snapshot.live);
            }
        }

        socket.on("disconnect", (reason) => {
            console.log(`Socket.IO client disconnected (${socket.id}): ${reason}`);
        });
    });

    return io;
};

export const emitPLCData = (payload) => {
    if (io) {
        io.emit("plc:data", payload);
    }
};

export const emitPLCStatus = (status) => {
    if (io) {
        io.emit("plc:status", status);
    }
};

export const emitPLCStored = (record) => {
    if (io) {
        io.emit("plc:stored", record);
    }
};

export const emitPLCError = (errorInfo) => {
    if (io) {
        io.emit("plc:error", errorInfo);
    }
};

export const emitPLCEvent = (eventRecord) => {
    if (io) {
        io.emit("plc:event", eventRecord);
    }
};

export const emitSyncEvent = (eventName, payload) => {
    if (io) {
        io.emit(eventName, payload);
    }
};

export const getConnectedClientsCount = () => {
    return io ? io.engine.clientsCount : 0;
};

export const closeSocketIO = () => {
    return new Promise((resolve) => {
        if (!io) {
            return resolve();
        }
        io.close(() => {
            io = null;
            resolve();
        });
    });
};
