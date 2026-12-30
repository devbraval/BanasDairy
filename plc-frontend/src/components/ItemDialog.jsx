import React, { useEffect, useState } from 'react';
import { configService } from '../services/configService';
import {
  BASEU,
  MLAB,
  defUnit,
  hasRule,
  headOf,
  ratioMap,
  ruleTxt,
  unitList,
  usesRatio,
} from '../utils/conversions';

export function ItemDialog({
  open,
  itemId,
  defaultHead = 'Production',
  cfg,
  docs,
  onClose,
  onSaved,
}) {
  const it = itemId ? cfg.itemsAll.find((x) => x.id === itemId) : null;
  const ready = Boolean(it && it.is_builtin);
  const used = Boolean(
    it && docs.some((d) => d.lines.some((l) => l.item === itemId))
  );

  const [head, setHead] = useState('Production');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [measure, setMeasure] = useState('potato');
  const [du, setDu] = useState('kg');
  const [unit, setUnit] = useState('');
  const [pw, setPw] = useState('');
  const [pcs, setPcs] = useState('');
  const [rule, setRule] = useState('');
  const [weight, setWeight] = useState('');
  const [ratio, setRatio] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const rm = ratioMap(cfg.itemsAll);
    const m = it ? it.measure : 'potato';
    const rValid = it && cfg.rules.find((r) => r.id === it.rule) ? it.rule : '';
    setHead(it ? headOf(it) : defaultHead || 'Production');
    setCode(it ? it.code || '' : '');
    setName(it ? it.name : '');
    setMeasure(m);
    setUnit(it ? it.unit || '' : '');
    setRule(rValid);
    setPw(it && it.pw ? String(it.pw) : '');
    setPcs(it && it.pcs ? String(it.pcs) : '');
    setWeight(it && it.weight ? String(it.weight) : '');
    setRatio(it && usesRatio(itemId) ? String(it.ratio || rm[itemId] || '') : '');
    setDu(it ? defUnit(it, cfg) : BASEU[m] || '');
    setErr('');
  }, [open, itemId, defaultHead, it, cfg]);

  if (!open) return null;

  const oil = itemId === 'oil';
  const showRules = hasRule(measure);
  const selectedRuleObj =
    showRules &&
    (cfg.rules.find((r) => r.id === rule) ||
      (measure === 'fries'
        ? cfg.rules.find((r) => r.id === cfg.primary)
        : null));
  const pwLocked = Boolean(selectedRuleObj && selectedRuleObj.kg > 0);
  const displayedPw = pwLocked ? String(+(selectedRuleObj.kg * 1000).toFixed(3)) : pw;

  const tempItem = {
    ...(it && it.measure === measure ? it : { measure }),
    measure,
    rule: showRules ? rule : '',
    pw: parseFloat(displayedPw),
    unit,
    id: itemId || '',
  };
  const duOptions = unitList(tempItem, cfg);
  const showUnitInput = measure === 'other' && !oil;
  const showDuSelect = measure !== 'other' || oil;
  const isBaseKg = measure !== 'other' && BASEU[measure] === 'kg';
  const showWeight = !(itemId === 'fries' || isBaseKg);

  const handleSave = async () => {
    const c = code.trim();
    const n = name.trim();
    const u = unit.trim();
    const w = parseFloat(weight);
    const R = parseFloat(ratio);

    if (!c) return setErr('Type an item code.');
    if (!n) return setErr('Type an item name.');
    if (n.length > 40) return setErr('Keep the item name under 40 letters.');

    const pwVal = showRules && !pwLocked ? parseFloat(pw) : NaN;
    const pcsVal = showRules && pcs !== '' ? Number(pcs) : null;
    if (pcs !== '' && pcsVal !== null && !(Number.isInteger(pcsVal) && pcsVal > 0)) {
      return setErr('Pieces must be a whole number, 1 or more.');
    }
    if (measure === 'other' && !u && !oil) {
      return setErr('Type the unit for this item.');
    }

    const payload = {
      head,
      code: c,
      name: n,
      measure,
      unit: measure === 'other' ? u : null,
      du: showDuSelect ? (duOptions.includes(du) ? du : duOptions[0] || null) : null,
      rule: showRules ? rule : '',
      pw: pwVal > 0 ? pwVal : null,
      pcs: pcsVal,
      weight: isBaseKg ? 1 : w > 0 ? w : null,
      ratio: itemId && usesRatio(itemId) && R > 0 ? R : null,
    };

    setSaving(true);
    try {
      const res = itemId
        ? await configService.updateItem(itemId, payload)
        : await configService.createItem(payload);
      await onSaved(res.data, Boolean(itemId));
      onClose();
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 35, 64, 0.45)',
        display: 'grid',
        placeItems: 'center',
        zIndex: 1000,
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        style={{
          background: '#fff',
          border: '1px solid #d5dee8',
          borderRadius: 14,
          padding: 18,
          width: 'min(440px, 92vw)',
          boxShadow: '0 24px 60px rgba(15, 35, 64, 0.35)',
        }}
      >
        <h3 style={{ margin: '0 0 8px' }}>{it ? 'Edit item' : 'Add item'}</h3>
        <div className="eform" style={{ margin: 0 }}>
          <label>
            Header
            <select value={head} onChange={(e) => setHead(e.target.value)}>
              <option>Production</option>
              <option>Consumption</option>
              <option>Wastage</option>
            </select>
          </label>
          <label>
            Item code
            <input
              maxLength={20}
              placeholder="Type a code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <label>
            Item name
            <input
              maxLength={40}
              placeholder="e.g. Boiler fuel"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </label>
          <label>
            Measured as
            <select
              value={measure}
              disabled={ready || used}
              onChange={(e) => {
                const nextM = e.target.value;
                setMeasure(nextM);
                setDu(BASEU[nextM] || '');
              }}
            >
              {Object.keys(MLAB)
                .filter((k) => k !== 'fries' || itemId === 'fries')
                .map((k) => (
                  <option key={k} value={k}>
                    {MLAB[k]}
                  </option>
                ))}
            </select>
          </label>
          {showDuSelect && (
            <label>
              Unit
              <select
                value={duOptions.includes(du) ? du : duOptions[0] || ''}
                onChange={(e) => setDu(e.target.value)}
              >
                {duOptions.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
          )}
          {showUnitInput && (
            <label>
              Unit
              <input
                maxLength={20}
                placeholder="e.g. drum"
                disabled={ready || used}
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              />
            </label>
          )}
          {showRules && (
            <div style={{ flex: '0 0 100%', display: 'flex', gap: 10, alignItems: 'flex-end' }}>
              <label style={{ flex: 1, minWidth: 0 }}>
                Weight of 1 packet (g)
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="optional, e.g. 200"
                  style={{ width: '100%' }}
                  disabled={pwLocked}
                  value={displayedPw}
                  onChange={(e) => setPw(e.target.value)}
                />
              </label>
              <label style={{ flex: 1, minWidth: 0 }}>
                Pieces in 1 packet
                <input
                  type="number"
                  step="1"
                  min="1"
                  placeholder="optional, e.g. 40"
                  style={{ width: '100%' }}
                  value={pcs}
                  onChange={(e) => setPcs(e.target.value)}
                />
              </label>
            </div>
          )}
          {showRules && (
            <label style={{ flex: '0 0 100%' }}>
              Box rule
              <select value={rule} onChange={(e) => setRule(e.target.value)}>
                <option value="">
                  {itemId === 'fries' ? 'Same as report rule' : 'No rule'}
                </option>
                {cfg.rules.map((r) => (
                  <option key={r.id} value={r.id}>
                    {ruleTxt(r)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {showWeight && (
            <label>
              Weight of 1 unit (kg)
              <input
                type="number"
                step="any"
                min="0"
                placeholder="optional"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
              />
            </label>
          )}
          {it && usesRatio(itemId) && (
            <label>
              Used for 1 kg fries
              <input
                type="number"
                step="any"
                min="0"
                value={ratio}
                onChange={(e) => setRatio(e.target.value)}
              />
            </label>
          )}
        </div>
        {err && (
          <div role="alert" style={{ color: '#c62828', margin: '8px 0' }}>
            {err}
          </div>
        )}
        <div className="rbar" style={{ marginBottom: 0 }}>
          <button type="button" className="btn pri" disabled={saving} onClick={handleSave}>
            {saving ? 'Saving…' : it ? 'Save changes' : 'Add item'}
          </button>
          <button type="button" className="btn sm" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export function MessageDialog({ open, title = 'Item added', message, onClose }) {
  if (!open) return null;
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 35, 64, 0.45)',
        display: 'grid',
        placeItems: 'center',
        zIndex: 1001,
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        style={{
          background: '#fff',
          border: '1px solid #d5dee8',
          borderRadius: 14,
          padding: 20,
          width: 'min(340px, 90vw)',
          textAlign: 'center',
          boxShadow: '0 24px 60px rgba(15, 35, 64, 0.35)',
        }}
      >
        <h3 style={{ margin: '0 0 6px' }}>{title}</h3>
        <p style={{ margin: '0 0 14px' }}>{message}</p>
        <button type="button" className="btn pri" onClick={onClose}>
          OK
        </button>
      </div>
    </div>
  );
}
