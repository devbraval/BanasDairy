import env from "../config/env.js";

export const corsMiddleware = (req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", env.server.corsOrigin);
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

    if (req.method === "OPTIONS") {
        return res.sendStatus(204);
    }

    next();
};
