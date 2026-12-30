import {
    clearManualEntries,
    clearQuickEntries,
    createManualEntriesBatch,
    createQuickEntry,
    deleteManualEntry,
    deleteQuickEntry,
    listManualEntries,
    listQuickEntries,
    updateManualEntry
} from "../services/entries.service.js";
import { emitSyncEvent } from "../services/socket.service.js";

/* Manual Data Entries */
export const getEntries = async (req, res, next) => {
    try {
        const from = req.query.from ? new Date(String(req.query.from)) : null;
        const to = req.query.to ? new Date(String(req.query.to)) : null;
        const data = await listManualEntries({
            from: from && !Number.isNaN(from.getTime()) ? from : null,
            to: to && !Number.isNaN(to.getTime()) ? to : null,
            type: req.query.type || null
        });
        res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

export const postEntries = async (req, res, next) => {
    try {
        const created = await createManualEntriesBatch(req.body);
        const all = await listManualEntries();
        emitSyncEvent("entries:updated", all);
        res.status(201).json({ success: true, data: created, all });
    } catch (error) {
        next(error);
    }
};

export const putEntry = async (req, res, next) => {
    try {
        const updated = await updateManualEntry(req.params.id, req.body);
        const all = await listManualEntries();
        emitSyncEvent("entries:updated", all);
        res.status(200).json({ success: true, data: updated, all });
    } catch (error) {
        next(error);
    }
};

export const removeEntry = async (req, res, next) => {
    try {
        const result = await deleteManualEntry(req.params.id);
        const all = await listManualEntries();
        emitSyncEvent("entries:updated", all);
        res.status(200).json({ success: true, data: result, all });
    } catch (error) {
        next(error);
    }
};

export const removeAllEntries = async (_req, res, next) => {
    try {
        const result = await clearManualEntries();
        emitSyncEvent("entries:updated", []);
        res.status(200).json({ success: true, data: result, all: [] });
    } catch (error) {
        next(error);
    }
};

/* Quick Entries */
export const getQuickEntries = async (req, res, next) => {
    try {
        const from = req.query.from ? new Date(String(req.query.from)) : null;
        const to = req.query.to ? new Date(String(req.query.to)) : null;
        const data = await listQuickEntries({
            from: from && !Number.isNaN(from.getTime()) ? from : null,
            to: to && !Number.isNaN(to.getTime()) ? to : null
        });
        res.status(200).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

export const postQuickEntry = async (req, res, next) => {
    try {
        const created = await createQuickEntry(req.body);
        const all = await listQuickEntries();
        emitSyncEvent("quickEntries:updated", all);
        res.status(201).json({ success: true, data: created, all });
    } catch (error) {
        next(error);
    }
};

export const removeQuickEntry = async (req, res, next) => {
    try {
        const result = await deleteQuickEntry(req.params.id);
        const all = await listQuickEntries();
        emitSyncEvent("quickEntries:updated", all);
        res.status(200).json({ success: true, data: result, all });
    } catch (error) {
        next(error);
    }
};

export const removeAllQuickEntries = async (_req, res, next) => {
    try {
        const result = await clearQuickEntries();
        emitSyncEvent("quickEntries:updated", []);
        res.status(200).json({ success: true, data: result, all: [] });
    } catch (error) {
        next(error);
    }
};
