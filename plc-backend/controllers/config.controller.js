import {
    createItem,
    createRule,
    createShift,
    createUnit,
    deleteItem,
    deleteRule,
    deleteShift,
    deleteUnit,
    getFullConfiguration,
    listItems,
    listRates,
    listRules,
    listShifts,
    listUnits,
    replaceAllShifts,
    restoreDeletedItems,
    setPrimaryRule,
    updateItem,
    updateRate,
    updateRule,
    updateShift,
    updateUnit
} from "../services/masterData.service.js";
import { emitSyncEvent } from "../services/socket.service.js";

const broadcastConfig = async () => {
    const config = await getFullConfiguration();
    emitSyncEvent("config:updated", config);
    return config;
};

export const getConfig = async (_req, res, next) => {
    try {
        const data = await getFullConfiguration();
        res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

/* Items */
export const getItems = async (req, res, next) => {
    try {
        const includeDeleted = req.query.includeDeleted === "true";
        const data = await listItems(includeDeleted);
        res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

export const postItem = async (req, res, next) => {
    try {
        const item = await createItem(req.body);
        const config = await broadcastConfig();
        res.status(201).json({ success: true, data: item, config });
    } catch (error) {
        next(error);
    }
};

export const putItem = async (req, res, next) => {
    try {
        const item = await updateItem(req.params.id, req.body);
        const config = await broadcastConfig();
        res.status(200).json({ success: true, data: item, config });
    } catch (error) {
        next(error);
    }
};

export const removeItem = async (req, res, next) => {
    try {
        const result = await deleteItem(req.params.id);
        const config = await broadcastConfig();
        res.status(200).json({ success: true, data: result, config });
    } catch (error) {
        next(error);
    }
};

export const postRestoreItems = async (_req, res, next) => {
    try {
        await restoreDeletedItems();
        const config = await broadcastConfig();
        res.status(200).json({ success: true, data: config.items, config });
    } catch (error) {
        next(error);
    }
};

/* Packaging Rules */
export const getRules = async (_req, res, next) => {
    try {
        const data = await listRules();
        res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

export const postRule = async (req, res, next) => {
    try {
        const rule = await createRule(req.body);
        const config = await broadcastConfig();
        res.status(201).json({ success: true, data: rule, config });
    } catch (error) {
        next(error);
    }
};

export const putRule = async (req, res, next) => {
    try {
        const rule = await updateRule(req.params.id, req.body);
        const config = await broadcastConfig();
        res.status(200).json({ success: true, data: rule, config });
    } catch (error) {
        next(error);
    }
};

export const patchPrimaryRule = async (req, res, next) => {
    try {
        const rules = await setPrimaryRule(req.params.id);
        const config = await broadcastConfig();
        res.status(200).json({ success: true, data: rules, config });
    } catch (error) {
        next(error);
    }
};

export const removeRule = async (req, res, next) => {
    try {
        const rules = await deleteRule(req.params.id);
        const config = await broadcastConfig();
        res.status(200).json({ success: true, data: rules, config });
    } catch (error) {
        next(error);
    }
};

/* Shifts */
export const getShifts = async (_req, res, next) => {
    try {
        const data = await listShifts();
        res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

export const postShift = async (req, res, next) => {
    try {
        const shifts = await createShift(req.body);
        const config = await broadcastConfig();
        res.status(201).json({ success: true, data: shifts, config });
    } catch (error) {
        next(error);
    }
};

export const putShiftsBulk = async (req, res, next) => {
    try {
        const shifts = await replaceAllShifts(req.body.shifts);
        const config = await broadcastConfig();
        res.status(200).json({ success: true, data: shifts, config });
    } catch (error) {
        next(error);
    }
};

export const putShift = async (req, res, next) => {
    try {
        const shifts = await updateShift(req.params.id, req.body);
        const config = await broadcastConfig();
        res.status(200).json({ success: true, data: shifts, config });
    } catch (error) {
        next(error);
    }
};

export const removeShift = async (req, res, next) => {
    try {
        const shifts = await deleteShift(req.params.id);
        const config = await broadcastConfig();
        res.status(200).json({ success: true, data: shifts, config });
    } catch (error) {
        next(error);
    }
};

/* Units */
export const getUnits = async (_req, res, next) => {
    try {
        const data = await listUnits();
        res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

export const postUnit = async (req, res, next) => {
    try {
        const unit = await createUnit(req.body);
        const config = await broadcastConfig();
        res.status(201).json({ success: true, data: unit, config });
    } catch (error) {
        next(error);
    }
};

export const putUnit = async (req, res, next) => {
    try {
        const unit = await updateUnit(req.params.id, req.body);
        const config = await broadcastConfig();
        res.status(200).json({ success: true, data: unit, config });
    } catch (error) {
        next(error);
    }
};

export const removeUnit = async (req, res, next) => {
    try {
        const result = await deleteUnit(req.params.id);
        const config = await broadcastConfig();
        res.status(200).json({ success: true, data: result, config });
    } catch (error) {
        next(error);
    }
};

/* Rates */
export const getRates = async (_req, res, next) => {
    try {
        const data = await listRates();
        res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

export const putRate = async (req, res, next) => {
    try {
        const data = await updateRate(req.params.key, req.body.rate);
        const config = await broadcastConfig();
        res.status(200).json({ success: true, data, config });
    } catch (error) {
        next(error);
    }
};
