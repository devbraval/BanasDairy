import pool from "../config/db.js";
import { listShifts } from "./masterData.service.js";

const httpError = (statusCode, message) => {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
};

const pad2 = (n) => String(n).padStart(2, "0");

const computePostingInfo = (tsMs, shifts) => {
    const d = new Date(tsMs);
    const h = d.getHours();
    const dayStart = shifts[0]?.start ?? 6;
    const late = h < dayStart;
    const bizDate = new Date(d.getFullYear(), d.getMonth(), d.getDate() - (late ? 1 : 0));
    const shOff = (hr) => (hr - dayStart + 24) % 24;
    let shiftId = shifts[0]?.id || "A";
    for (const s of shifts) {
        if (shOff(s.start) <= shOff(h)) {
            shiftId = s.id;
        }
    }
    return { late, shiftId, bizDate };
};

const mapManualRow = (r) => ({
    id: r.id,
    no: r.entry_no,
    type: r.entry_type,
    ts0: new Date(r.ts0).getTime(),
    ref: r.ref,
    by: r.entered_by,
    note: r.note,
    lines: Array.isArray(r.lines) ? r.lines : []
});

export const listManualEntries = async ({ from = null, to = null, type = null } = {}) => {
    const conds = [];
    const params = [];
    if (from) {
        params.push(from);
        conds.push(`ts0 >= $${params.length}`);
    }
    if (to) {
        params.push(to);
        conds.push(`ts0 < $${params.length}`);
    }
    if (type && type !== "All") {
        params.push(type);
        conds.push(`entry_type = $${params.length}`);
    }
    const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
    const res = await pool.query(`SELECT * FROM manual_entries ${where} ORDER BY ts0 DESC, created_at DESC`, params);
    return res.rows.map(mapManualRow);
};

export const createManualEntriesBatch = async ({ ts0, ref = "", by = "—", note = "", documents }) => {
    const tsMs = Number(ts0);
    if (!Number.isFinite(tsMs)) {
        throw httpError(400, "Valid entry timestamp 'ts0' is required");
    }
    if (!Array.isArray(documents) || documents.length === 0) {
        throw httpError(400, "At least one entry document with lines is required");
    }

    const shifts = await listShifts();
    const { bizDate } = computePostingInfo(tsMs, shifts);
    const ymd =
        String(bizDate.getFullYear()).slice(2) +
        pad2(bizDate.getMonth() + 1) +
        pad2(bizDate.getDate());

    const prefixMap = { Production: "PRD", Consumption: "CON", Wastage: "WST" };
    const created = [];

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        for (const doc of documents) {
            if (!prefixMap[doc.type]) {
                throw httpError(400, `Invalid entry type '${doc.type}'`);
            }
            if (!Array.isArray(doc.lines) || doc.lines.length === 0) {
                throw httpError(400, `Document '${doc.type}' must contain at least one line`);
            }
            const prefix = `${prefixMap[doc.type]}-${ymd}`;
            const seqRes = await client.query(
                "SELECT entry_no FROM manual_entries WHERE entry_no LIKE $1",
                [`${prefix}-%`]
            );
            const maxSeq = seqRes.rows.reduce((max, row) => {
                const n = Number(String(row.entry_no).slice(-3)) || 0;
                return Math.max(max, n);
            }, 0);

            const entryNo = `${prefix}-${String(maxSeq + 1).padStart(3, "0")}`;
            const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

            const ins = await client.query(
                `INSERT INTO manual_entries (id, entry_no, entry_type, ts0, ref, entered_by, note, lines)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
                 RETURNING *`,
                [
                    id,
                    entryNo,
                    doc.type,
                    new Date(tsMs),
                    String(ref || "").trim().slice(0, 40),
                    String(by || "—").trim().slice(0, 60) || "—",
                    String(note || "").trim().slice(0, 200),
                    JSON.stringify(doc.lines)
                ]
            );
            created.push(mapManualRow(ins.rows[0]));
        }
        await client.query("COMMIT");
        return created;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
};

export const updateManualEntry = async (id, { ts0, ref = "", by = "—", note = "", lines }) => {
    const existing = await pool.query("SELECT * FROM manual_entries WHERE id = $1", [id]);
    if (existing.rowCount === 0) {
        throw httpError(404, `Entry '${id}' not found`);
    }
    const cur = existing.rows[0];
    const tsMs = Number(ts0);
    if (!Number.isFinite(tsMs) || !Array.isArray(lines) || lines.length === 0) {
        throw httpError(400, "Valid timestamp and at least one line are required");
    }

    const shifts = await listShifts();
    const { bizDate } = computePostingInfo(tsMs, shifts);
    const ymd =
        String(bizDate.getFullYear()).slice(2) +
        pad2(bizDate.getMonth() + 1) +
        pad2(bizDate.getDate());

    let entryNo = cur.entry_no;
    if (!entryNo.includes(`-${ymd}-`)) {
        const prefixMap = { Production: "PRD", Consumption: "CON", Wastage: "WST" };
        const prefix = `${prefixMap[cur.entry_type]}-${ymd}`;
        const seqRes = await pool.query("SELECT entry_no FROM manual_entries WHERE entry_no LIKE $1", [`${prefix}-%`]);
        const maxSeq = seqRes.rows.reduce((max, row) => Math.max(max, Number(String(row.entry_no).slice(-3)) || 0), 0);
        entryNo = `${prefix}-${String(maxSeq + 1).padStart(3, "0")}`;
    }

    const res = await pool.query(
        `UPDATE manual_entries
         SET entry_no = $2, ts0 = $3, ref = $4, entered_by = $5, note = $6, lines = $7::jsonb, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [
            id,
            entryNo,
            new Date(tsMs),
            String(ref || "").trim().slice(0, 40),
            String(by || "—").trim().slice(0, 60) || "—",
            String(note || "").trim().slice(0, 200),
            JSON.stringify(lines)
        ]
    );
    return mapManualRow(res.rows[0]);
};

export const deleteManualEntry = async (id) => {
    const res = await pool.query("DELETE FROM manual_entries WHERE id = $1 RETURNING id", [id]);
    if (res.rowCount === 0) {
        throw httpError(404, `Entry '${id}' not found`);
    }
    return { deleted: true, id };
};

export const clearManualEntries = async () => {
    const res = await pool.query("DELETE FROM manual_entries");
    return { deletedCount: res.rowCount };
};

/* ---------- QUICK ENTRIES ---------- */

const mapQuickRow = (r) => ({
    id: r.id,
    no: r.entry_no,
    ts: new Date(r.recorded_at).getTime(),
    cat: r.category,
    key: r.item_key,
    name: r.item_name,
    val: r.value,
    unit: r.unit,
    by: r.entered_by,
    note: r.note
});

export const listQuickEntries = async ({ from = null, to = null } = {}) => {
    const conds = [];
    const params = [];
    if (from) {
        params.push(from);
        conds.push(`recorded_at >= $${params.length}`);
    }
    if (to) {
        params.push(to);
        conds.push(`recorded_at < $${params.length}`);
    }
    const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
    const res = await pool.query(`SELECT * FROM quick_entries ${where} ORDER BY recorded_at DESC, created_at DESC`, params);
    return res.rows.map(mapQuickRow);
};

export const createQuickEntry = async ({ ts, cat, key, name, val, unit, by = "—", note = "" }) => {
    const tsMs = Number(ts);
    const numVal = Number(val);
    const cleanName = String(name || "").trim();
    const cleanUnit = String(unit || "").trim();

    if (!Number.isFinite(tsMs)) throw httpError(400, "Valid timestamp is required");
    if (!cleanName) throw httpError(400, "Item name is required");
    if (!cleanUnit) throw httpError(400, "Unit is required");
    if (!Number.isFinite(numVal)) throw httpError(400, "Numeric value is required");
    if (cleanUnit !== "°C" && numVal < 0) throw httpError(400, "Value cannot be negative");

    const d = new Date(tsMs);
    const ymd = String(d.getFullYear()).slice(2) + pad2(d.getMonth() + 1) + pad2(d.getDate());
    const prefix = `ENT-${ymd}`;
    const seqRes = await pool.query("SELECT entry_no FROM quick_entries WHERE entry_no LIKE $1", [`${prefix}-%`]);
    const maxSeq = seqRes.rows.reduce((max, row) => Math.max(max, Number(String(row.entry_no).slice(-3)) || 0), 0);
    const entryNo = `${prefix}-${String(maxSeq + 1).padStart(3, "0")}`;
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

    const res = await pool.query(
        `INSERT INTO quick_entries (id, entry_no, recorded_at, category, item_key, item_name, value, unit, entered_by, note)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
            id,
            entryNo,
            new Date(tsMs),
            String(cat || "Other").trim(),
            String(key || "custom").trim(),
            cleanName,
            numVal,
            cleanUnit,
            String(by || "—").trim().slice(0, 60) || "—",
            String(note || "").trim().slice(0, 200)
        ]
    );
    return mapQuickRow(res.rows[0]);
};

export const deleteQuickEntry = async (id) => {
    const res = await pool.query("DELETE FROM quick_entries WHERE id = $1 RETURNING id", [id]);
    if (res.rowCount === 0) {
        throw httpError(404, `Quick entry '${id}' not found`);
    }
    return { deleted: true, id };
};

export const clearQuickEntries = async () => {
    const res = await pool.query("DELETE FROM quick_entries");
    return { deletedCount: res.rowCount };
};
