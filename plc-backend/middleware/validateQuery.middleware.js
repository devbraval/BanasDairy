const MAX_LIMIT = 1000;
const DEFAULT_LIMIT = 100;

const parseOptionalDate = (value, fieldName) => {
    if (value === undefined || value === "") {
        return null;
    }
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) {
        const err = new Error(`Invalid '${fieldName}' ISO timestamp`);
        err.statusCode = 400;
        throw err;
    }
    return date;
};

export const validateHistoryQuery = (req, _res, next) => {
    try {
        const { limit, offset, from, to, order, motorStatus } = req.query;

        let parsedLimit = DEFAULT_LIMIT;
        if (limit !== undefined) {
            parsedLimit = Number(limit);
            if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > MAX_LIMIT) {
                const err = new Error(`'limit' must be an integer between 1 and ${MAX_LIMIT}`);
                err.statusCode = 400;
                throw err;
            }
        }

        let parsedOffset = 0;
        if (offset !== undefined) {
            parsedOffset = Number(offset);
            if (!Number.isInteger(parsedOffset) || parsedOffset < 0) {
                const err = new Error("'offset' must be a non-negative integer");
                err.statusCode = 400;
                throw err;
            }
        }

        const parsedFrom = parseOptionalDate(from, "from");
        const parsedTo = parseOptionalDate(to, "to");
        if (parsedFrom && parsedTo && parsedFrom > parsedTo) {
            const err = new Error("'from' must be earlier than or equal to 'to'");
            err.statusCode = 400;
            throw err;
        }

        let parsedOrder = "DESC";
        if (order !== undefined) {
            const normalized = String(order).toUpperCase();
            if (normalized !== "ASC" && normalized !== "DESC") {
                const err = new Error("'order' must be 'asc' or 'desc'");
                err.statusCode = 400;
                throw err;
            }
            parsedOrder = normalized;
        }

        let parsedMotorStatus = null;
        if (motorStatus !== undefined && motorStatus !== "") {
            const normalized = String(motorStatus).toLowerCase();
            if (normalized === "true") {
                parsedMotorStatus = true;
            } else if (normalized === "false") {
                parsedMotorStatus = false;
            } else {
                const err = new Error("'motorStatus' must be 'true' or 'false'");
                err.statusCode = 400;
                throw err;
            }
        }

        req.validatedQuery = {
            limit: parsedLimit,
            offset: parsedOffset,
            from: parsedFrom,
            to: parsedTo,
            order: parsedOrder,
            motorStatus: parsedMotorStatus
        };

        next();
    } catch (error) {
        next(error);
    }
};

export const validateStatsQuery = (req, _res, next) => {
    try {
        const { from, to } = req.query;
        const parsedFrom = parseOptionalDate(from, "from");
        const parsedTo = parseOptionalDate(to, "to");

        if (parsedFrom && parsedTo && parsedFrom > parsedTo) {
            const err = new Error("'from' must be earlier than or equal to 'to'");
            err.statusCode = 400;
            throw err;
        }

        req.validatedQuery = {
            from: parsedFrom,
            to: parsedTo
        };

        next();
    } catch (error) {
        next(error);
    }
};
