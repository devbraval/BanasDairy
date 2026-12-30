import { getDayReport } from "../services/report.service.js";

export const fetchDayReport = async (req, res, next) => {
    try {
        const now = new Date();
        const defaultFrom = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 6, 0, 0, 0);
        if (now.getHours() < 6) {
            defaultFrom.setDate(defaultFrom.getDate() - 1);
        }
        const defaultTo = new Date(defaultFrom.getTime() + 24 * 3600 * 1000);

        const from = req.query.from ? new Date(String(req.query.from)) : defaultFrom;
        const to = req.query.to ? new Date(String(req.query.to)) : defaultTo;

        if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
            const err = new Error("Invalid 'from' or 'to' timestamp");
            err.statusCode = 400;
            throw err;
        }
        if (from >= to) {
            const err = new Error("'to' must be later than 'from'");
            err.statusCode = 400;
            throw err;
        }

        const shift = req.query.shift ? String(req.query.shift).trim() : "";
        const data = await getDayReport({ from, to, shift });

        res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};
