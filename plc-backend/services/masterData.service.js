import pool from "../config/db.js";

const httpError = (statusCode, message) => {
    const err = new Error(message);
    err.statusCode = statusCode;
    return err;
};

/* ---------- SHIFTS ---------- */

export const listShifts = async () => {
    const res = await pool.query(
        `SELECT id, name, start_hour AS start, sort_order, in_charge, qa_lead, tech_lead
         FROM shifts
         ORDER BY sort_order ASC, start_hour ASC`
    );
    return res.rows;
};

const normalizeAndValidateShifts = (list) => {
    if (!Array.isArray(list) || list.length === 0 || list.length > 6) {
        throw httpError(400, "Shifts list must contain between 1 and 6 shifts");
    }
    const starts = new Set();
    const names = new Set();
    for (const s of list) {
        if (!s || typeof s.name !== "string" || !s.name.trim() || s.name.trim().length > 20) {
            throw httpError(400, "Each shift must have a valid name (1-20 characters)");
        }
        if (!Number.isInteger(s.start) || s.start < 0 || s.start > 23) {
            throw httpError(400, "Shift start hour must be an integer between 0 and 23");
        }
        if (starts.has(s.start)) {
            throw httpError(400, "Each shift must have a unique start hour");
        }
        if (names.has(s.name.trim().toLowerCase())) {
            throw httpError(400, "Each shift must have a unique name");
        }
        starts.add(s.start);
        names.add(s.name.trim().toLowerCase());
    }
    const firstStart = list[0].start;
    return list
        .map((s) => ({
            id: s.id,
            name: s.name.trim(),
            start: s.start,
            in_charge: s.in_charge || "Not assigned",
            qa_lead: s.qa_lead || "Not assigned",
            tech_lead: s.tech_lead || "Not assigned"
        }))
        .sort((a, b) => ((a.start - firstStart + 24) % 24) - ((b.start - firstStart + 24) % 24));
};

export const replaceAllShifts = async (list) => {
    const ordered = normalizeAndValidateShifts(list);
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query("DELETE FROM shifts");
        for (let i = 0; i < ordered.length; i += 1) {
            const s = ordered[i];
            await client.query(
                `INSERT INTO shifts (id, name, start_hour, sort_order, in_charge, qa_lead, tech_lead)
                 VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [s.id, s.name, s.start, i, s.in_charge, s.qa_lead, s.tech_lead]
            );
        }
        await client.query("COMMIT");
        return listShifts();
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
};

export const createShift = async ({ name, start }) => {
    const existing = await listShifts();
    if (existing.length >= 6) {
        throw httpError(400, "Maximum of 6 shifts allowed");
    }
    const id = "S" + Date.now().toString(36);
    const next = existing.concat({ id, name: String(name || "").trim(), start: Number(start) });
    return replaceAllShifts(next);
};

export const updateShift = async (id, patch) => {
    const existing = await listShifts();
    const idx = existing.findIndex((s) => s.id === id);
    if (idx < 0) {
        throw httpError(404, `Shift '${id}' not found`);
    }
    const next = existing.map((s, i) =>
        i === idx
            ? {
                  ...s,
                  name: patch.name !== undefined ? String(patch.name).trim() : s.name,
                  start: patch.start !== undefined ? Number(patch.start) : s.start
              }
            : s
    );
    return replaceAllShifts(next);
};

export const deleteShift = async (id) => {
    const existing = await listShifts();
    if (existing.length < 2) {
        throw httpError(400, "Keep at least one shift");
    }
    if (!existing.some((s) => s.id === id)) {
        throw httpError(404, `Shift '${id}' not found`);
    }
    return replaceAllShifts(existing.filter((s) => s.id !== id));
};

/* ---------- PACKAGING RULES ---------- */

export const listRules = async () => {
    const res = await pool.query(
        `SELECT id, box_type AS box, packet_type AS packet, packets_per_box AS n,
                packet_kg AS kg, packet_size AS size, packet_unit AS unit, density AS den, is_primary
         FROM packaging_rules
         ORDER BY is_primary DESC, created_at ASC`
    );
    return res.rows;
};

export const createRule = async (payload) => {
    const box = String(payload.box || "").trim();
    const packet = String(payload.packet || "").trim();
    const n = Number(payload.n);
    const kg = Number(payload.kg);

    if (!box || !packet) {
        throw httpError(400, "Box type and packet type are required");
    }
    if (box.toLowerCase() === packet.toLowerCase()) {
        throw httpError(400, "Box type and packet type cannot be the same");
    }
    if (!Number.isInteger(n) || n < 1) {
        throw httpError(400, "Packets per box must be an integer >= 1");
    }
    if (!Number.isFinite(kg) || kg <= 0) {
        throw httpError(400, "Packet weight (kg) must be > 0");
    }

    const existing = await listRules();
    if (
        existing.some(
            (r) =>
                r.box === box &&
                r.packet === packet &&
                r.n === n &&
                Math.abs(r.kg - kg) < 1e-9
        )
    ) {
        throw httpError(409, "This exact packaging rule already exists");
    }

    const id = "r" + Date.now().toString(36);
    const res = await pool.query(
        `INSERT INTO packaging_rules (id, box_type, packet_type, packets_per_box, packet_kg, packet_size, packet_unit, density, is_primary)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false)
         RETURNING id, box_type AS box, packet_type AS packet, packets_per_box AS n,
                   packet_kg AS kg, packet_size AS size, packet_unit AS unit, density AS den, is_primary`,
        [id, box, packet, n, kg, payload.size ?? kg, payload.unit || "kg", payload.den ?? null]
    );
    return res.rows[0];
};

export const updateRule = async (id, payload) => {
    const box = String(payload.box || "").trim();
    const packet = String(payload.packet || "").trim();
    const n = Number(payload.n);
    const kg = Number(payload.kg);

    if (!box || !packet || !Number.isInteger(n) || n < 1 || !Number.isFinite(kg) || kg <= 0) {
        throw httpError(400, "Invalid packaging rule fields");
    }
    if (box.toLowerCase() === packet.toLowerCase()) {
        throw httpError(400, "Box type and packet type cannot be the same");
    }

    const res = await pool.query(
        `UPDATE packaging_rules
         SET box_type = $2, packet_type = $3, packets_per_box = $4, packet_kg = $5,
             packet_size = $6, packet_unit = $7, density = $8, updated_at = NOW()
         WHERE id = $1
         RETURNING id, box_type AS box, packet_type AS packet, packets_per_box AS n,
                   packet_kg AS kg, packet_size AS size, packet_unit AS unit, density AS den, is_primary`,
        [id, box, packet, n, kg, payload.size ?? kg, payload.unit || "kg", payload.den ?? null]
    );
    if (res.rowCount === 0) {
        throw httpError(404, `Rule '${id}' not found`);
    }
    return res.rows[0];
};

export const setPrimaryRule = async (id) => {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const check = await client.query("SELECT id FROM packaging_rules WHERE id = $1", [id]);
        if (check.rowCount === 0) {
            throw httpError(404, `Rule '${id}' not found`);
        }
        await client.query("UPDATE packaging_rules SET is_primary = false");
        await client.query("UPDATE packaging_rules SET is_primary = true, updated_at = NOW() WHERE id = $1", [id]);
        await client.query("COMMIT");
        return listRules();
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
};

export const deleteRule = async (id) => {
    const rules = await listRules();
    if (rules.length < 2) {
        throw httpError(400, "Keep at least one packaging rule");
    }
    const target = rules.find((r) => r.id === id);
    if (!target) {
        throw httpError(404, `Rule '${id}' not found`);
    }
    const itemUse = await pool.query(
        "SELECT name FROM items WHERE rule_id = $1 AND is_deleted = false LIMIT 1",
        [id]
    );
    if (itemUse.rowCount > 0) {
        throw httpError(400, `Rule is assigned to item '${itemUse.rows[0].name}'. Update that item first.`);
    }

    await pool.query("DELETE FROM packaging_rules WHERE id = $1", [id]);
    if (target.is_primary) {
        const remaining = rules.filter((r) => r.id !== id);
        if (remaining.length > 0) {
            await setPrimaryRule(remaining[0].id);
        }
    }
    return listRules();
};

/* ---------- UNITS ---------- */

export const listUnits = async () => {
    const res = await pool.query(
        `SELECT id, kind, name, factor_to_base AS factor, is_builtin
         FROM units
         ORDER BY kind ASC, is_builtin DESC, id ASC`
    );
    return res.rows;
};

export const createUnit = async ({ kind, name, factor }) => {
    if (!["mass", "volume", "energy"].includes(kind)) {
        throw httpError(400, "Unit kind must be mass, volume, or energy");
    }
    const cleanName = String(name || "").trim();
    const numFactor = Number(factor);
    if (!cleanName || cleanName.length > 30) {
        throw httpError(400, "Unit name must be 1-30 characters");
    }
    if (/\/h$/i.test(cleanName)) {
        throw httpError(400, "Hourly rate units are built in; choose another unit name");
    }
    if (!Number.isFinite(numFactor) || numFactor <= 0) {
        throw httpError(400, "Conversion factor must be a positive number");
    }

    const dup = await pool.query(
        "SELECT id FROM units WHERE kind = $1 AND LOWER(name) = LOWER($2)",
        [kind, cleanName]
    );
    if (dup.rowCount > 0) {
        throw httpError(409, `Unit '${cleanName}' already exists under ${kind}`);
    }

    const res = await pool.query(
        `INSERT INTO units (kind, name, factor_to_base, is_builtin)
         VALUES ($1, $2, $3, false)
         RETURNING id, kind, name, factor_to_base AS factor, is_builtin`,
        [kind, cleanName, numFactor]
    );
    return res.rows[0];
};

export const updateUnit = async (id, { name, factor }) => {
    const existing = await pool.query("SELECT * FROM units WHERE id = $1", [id]);
    if (existing.rowCount === 0) {
        throw httpError(404, "Unit not found");
    }
    const unit = existing.rows[0];
    if (unit.is_builtin) {
        throw httpError(400, "Built-in units are locked");
    }
    const numFactor = Number(factor);
    if (!Number.isFinite(numFactor) || numFactor <= 0) {
        throw httpError(400, "Conversion factor must be a positive number");
    }
    const cleanName = name !== undefined ? String(name).trim() : unit.name;
    if (!cleanName || cleanName.length > 30) {
        throw httpError(400, "Unit name must be 1-30 characters");
    }

    const res = await pool.query(
        `UPDATE units SET name = $2, factor_to_base = $3, updated_at = NOW()
         WHERE id = $1
         RETURNING id, kind, name, factor_to_base AS factor, is_builtin`,
        [id, cleanName, numFactor]
    );
    return res.rows[0];
};

export const deleteUnit = async (id) => {
    const existing = await pool.query("SELECT * FROM units WHERE id = $1", [id]);
    if (existing.rowCount === 0) {
        throw httpError(404, "Unit not found");
    }
    const unit = existing.rows[0];
    if (unit.is_builtin) {
        throw httpError(400, "Built-in units cannot be deleted");
    }
    const usedInRules = await pool.query("SELECT id FROM packaging_rules WHERE packet_unit = $1 LIMIT 1", [unit.name]);
    if (usedInRules.rowCount > 0) {
        throw httpError(400, `'${unit.name}' is used in a packaging rule`);
    }
    const usedInDocs = await pool.query(
        `SELECT id FROM manual_entries WHERE EXISTS (
            SELECT 1 FROM jsonb_array_elements(lines) AS l WHERE l->>'u' = $1
        ) LIMIT 1`,
        [unit.name]
    );
    if (usedInDocs.rowCount > 0) {
        throw httpError(400, `'${unit.name}' is used in a saved data entry`);
    }
    await pool.query("DELETE FROM units WHERE id = $1", [id]);
    return { deleted: true, id: Number(id) };
};

/* ---------- ITEMS ---------- */

const mapItemRow = (r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    head: r.head,
    measure: r.measure,
    unit: r.unit,
    du: r.default_unit,
    rule: r.rule_id || "",
    pw: r.packet_weight_g,
    pcs: r.pieces_per_packet,
    weight: r.unit_weight_kg,
    ratio: r.ratio_per_kg_fries,
    is_builtin: r.is_builtin,
    is_deleted: r.is_deleted
});

export const listItems = async (includeDeleted = false) => {
    const res = await pool.query(
        `SELECT * FROM items ${includeDeleted ? "" : "WHERE is_deleted = false"}
         ORDER BY CASE head WHEN 'Production' THEN 1 WHEN 'Consumption' THEN 2 ELSE 3 END, code ASC`
    );
    return res.rows.map(mapItemRow);
};

export const createItem = async (payload) => {
    const code = String(payload.code || "").trim();
    const name = String(payload.name || "").trim();
    const head = String(payload.head || "Production").trim();
    const measure = String(payload.measure || "potato").trim();

    if (!code || code.length > 20) throw httpError(400, "Item code is required (max 20 chars)");
    if (!name || name.length > 40) throw httpError(400, "Item name is required (max 40 chars)");
    if (!["Production", "Consumption", "Wastage"].includes(head)) throw httpError(400, "Invalid head");
    if (!["potato", "water", "power", "fries", "other"].includes(measure)) throw httpError(400, "Invalid measure");
    if (measure === "other" && !String(payload.unit || "").trim()) {
        throw httpError(400, "Custom unit is required when measure is 'other'");
    }

    const dup = await pool.query("SELECT id FROM items WHERE LOWER(code) = LOWER($1)", [code]);
    if (dup.rowCount > 0) {
        throw httpError(409, `Item code '${code}' is already used`);
    }

    const id = "i" + Date.now().toString(36);
    const res = await pool.query(
        `INSERT INTO items (id, code, name, head, measure, unit, default_unit, rule_id, packet_weight_g, pieces_per_packet, unit_weight_kg, ratio_per_kg_fries, is_builtin, is_deleted)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, false, false)
         RETURNING *`,
        [
            id,
            code,
            name,
            head,
            measure,
            measure === "other" ? String(payload.unit).trim() : null,
            payload.du || null,
            payload.rule || null,
            payload.pw > 0 ? Number(payload.pw) : null,
            payload.pcs > 0 ? Number(payload.pcs) : null,
            payload.weight > 0 ? Number(payload.weight) : null,
            payload.ratio > 0 ? Number(payload.ratio) : null
        ]
    );
    return mapItemRow(res.rows[0]);
};

export const updateItem = async (id, payload) => {
    const existingRes = await pool.query("SELECT * FROM items WHERE id = $1", [id]);
    if (existingRes.rowCount === 0) {
        throw httpError(404, `Item '${id}' not found`);
    }
    const cur = existingRes.rows[0];
    const code = payload.code !== undefined ? String(payload.code).trim() : cur.code;
    const name = payload.name !== undefined ? String(payload.name).trim() : cur.name;
    const head = payload.head !== undefined ? String(payload.head).trim() : cur.head;

    if (!code || code.length > 20) throw httpError(400, "Item code is required (max 20 chars)");
    if (!name || name.length > 40) throw httpError(400, "Item name is required (max 40 chars)");
    if (!["Production", "Consumption", "Wastage"].includes(head)) throw httpError(400, "Invalid head");

    const dup = await pool.query("SELECT id FROM items WHERE id <> $1 AND LOWER(code) = LOWER($2)", [id, code]);
    if (dup.rowCount > 0) {
        throw httpError(409, `Item code '${code}' is already used`);
    }

    const measure = cur.is_builtin ? cur.measure : (payload.measure || cur.measure);
    const unit = cur.is_builtin ? cur.unit : (measure === "other" ? (payload.unit ?? cur.unit) : null);

    const res = await pool.query(
        `UPDATE items
         SET code = $2, name = $3, head = $4, measure = $5, unit = $6, default_unit = $7,
             rule_id = $8, packet_weight_g = $9, pieces_per_packet = $10,
             unit_weight_kg = $11, ratio_per_kg_fries = $12, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [
            id,
            code,
            name,
            head,
            measure,
            unit,
            payload.du !== undefined ? payload.du : cur.default_unit,
            payload.rule !== undefined ? (payload.rule || null) : cur.rule_id,
            payload.pw !== undefined ? (payload.pw > 0 ? Number(payload.pw) : null) : cur.packet_weight_g,
            payload.pcs !== undefined ? (payload.pcs > 0 ? Number(payload.pcs) : null) : cur.pieces_per_packet,
            payload.weight !== undefined ? (payload.weight > 0 ? Number(payload.weight) : null) : cur.unit_weight_kg,
            payload.ratio !== undefined ? (payload.ratio > 0 ? Number(payload.ratio) : null) : cur.ratio_per_kg_fries
        ]
    );
    return mapItemRow(res.rows[0]);
};

export const deleteItem = async (id) => {
    const active = await pool.query("SELECT COUNT(*)::int AS cnt FROM items WHERE is_deleted = false");
    if (active.rows[0].cnt < 2) {
        throw httpError(400, "Keep at least one active item");
    }
    const existing = await pool.query("SELECT * FROM items WHERE id = $1", [id]);
    if (existing.rowCount === 0) {
        throw httpError(404, `Item '${id}' not found`);
    }
    const item = existing.rows[0];
    const used = await pool.query(
        `SELECT id FROM manual_entries WHERE EXISTS (
            SELECT 1 FROM jsonb_array_elements(lines) AS l WHERE l->>'item' = $1
        ) LIMIT 1`,
        [id]
    );
    if (item.is_builtin || used.rowCount > 0) {
        await pool.query("UPDATE items SET is_deleted = true, updated_at = NOW() WHERE id = $1", [id]);
    } else {
        await pool.query("DELETE FROM items WHERE id = $1", [id]);
    }
    return { deleted: true, id };
};

export const restoreDeletedItems = async () => {
    await pool.query("UPDATE items SET is_deleted = false, updated_at = NOW() WHERE is_deleted = true");
    return listItems(true);
};

/* ---------- RATES & FULL SNAPSHOT ---------- */

export const listRates = async () => {
    const res = await pool.query("SELECT key, label, rate, unit FROM plant_rates ORDER BY key ASC");
    return res.rows;
};

export const updateRate = async (key, rate) => {
    const num = Number(rate);
    if (!Number.isFinite(num) || num < 0) {
        throw httpError(400, "Rate must be a non-negative number");
    }
    const res = await pool.query(
        "UPDATE plant_rates SET rate = $2, updated_at = NOW() WHERE key = $1 RETURNING key, label, rate, unit",
        [key, num]
    );
    if (res.rowCount === 0) {
        throw httpError(404, `Rate '${key}' not found`);
    }
    return res.rows[0];
};

export const getFullConfiguration = async () => {
    const [items, rules, shifts, units, rates] = await Promise.all([
        listItems(true),
        listRules(),
        listShifts(),
        listUnits(),
        listRates()
    ]);

    return { items, rules, shifts, units, rates };
};
