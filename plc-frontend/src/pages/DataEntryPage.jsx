import React, { useEffect, useMemo, useState } from 'react';
import { ItemDialog, MessageDialog } from '../components/ItemDialog';
import SearchableItemSelect from '../components/SearchableItemSelect';
import { usePlc } from '../hooks/usePlc';
import { entriesService } from '../services/entriesService';
import {
  FLOWU,
  MKIND,
  MTY,
  aggDocs,
  baseTxt,
  convOf,
  convTxt,
  defUnit,
  dsh,
  dstr,
  fnum,
  h12,
  h24,
  headOf,
  hhmm,
  hrOpts,
  isoD,
  itemLabel,
  lRule,
  minOpts,
  pcsOf,
  pl,
  postInfo,
  rateF,
  ruleFor,
  ruleNames,
  rulesFor,
  saveCSV,
  shEnd,
  shGet,
  shLab,
  shN,
  t12,
  toBase,
  typeItems,
  unitList,
  utab,
} from '../utils/conversions';

const blank = () => ({ item: '', q: '', u: '' });

export default function DataEntryPage({ onGoConfig }) {
  const {
    shifts,
    cfg,
    docs,
    setDocs,
    refreshConfig,
  } = usePlc();

  const [mode, setMode] = useState('edit');
  const [dateStr, setDateStr] = useState(() => isoD(new Date()));
  const [hr, setHr] = useState(() => String(new Date().getHours() % 12 || 12));
  const [min, setMin] = useState(() =>
    String(Math.floor(new Date().getMinutes() / 5) * 5)
  );
  const [ap, setAp] = useState(() => (new Date().getHours() < 12 ? 'AM' : 'PM'));
  const [refVal, setRefVal] = useState('');
  const [byVal, setByVal] = useState('');
  const [noteVal, setNoteVal] = useState('');

  const [cols, setCols] = useState({
    Production: [blank()],
    Consumption: [blank()],
    Wastage: [blank()],
  });
  const [editingDoc, setEditingDoc] = useState(null);
  const [msg, setMsg] = useState({ text: '', ok: true });
  const [msg2, setMsg2] = useState({ text: '', ok: true });
  const [saving, setSaving] = useState(false);

  const [filtType, setFiltType] = useState('All');
  const [onlySelectedShift, setOnlySelectedShift] = useState(false);

  const [itemDialog, setItemDialog] = useState({
    open: false,
    defaultHead: 'Production',
    targetCol: null,
    targetIdx: null,
  });
  const [okDialog, setOkDialog] = useState({ open: false, text: '' });

  const activeItems = useMemo(
    () => cfg.itemsAll.filter((i) => !i.is_deleted),
    [cfg.itemsAll]
  );

  const nTs = useMemo(() => {
    if (!dateStr) return null;
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d, h24(hr, ap), Number(min)).getTime();
  }, [dateStr, hr, min, ap]);

  const currentPostInfo = useMemo(
    () => (nTs != null ? postInfo(nTs, shifts) : null),
    [nTs, shifts]
  );

  const selectedShiftId = currentPostInfo
    ? currentPostInfo.shift
    : shifts[0]?.id || 'A';

  const shiftHours = useMemo(() => {
    const s = shGet(selectedShiftId, shifts);
    const e = shEnd(selectedShiftId, shifts);
    return (e - (s?.start ?? 6) + 24) % 24 || 24;
  }, [selectedShiftId, shifts]);

  const minOptions = useMemo(() => {
    const opts = minOpts();
    if (!opts.some(([v]) => v === min)) {
      opts.push([min, min.padStart(2, '0')]);
      opts.sort((a, b) => Number(a[0]) - Number(b[0]));
    }
    return opts;
  }, [min]);

  const setNow = () => {
    const n = new Date();
    setDateStr(isoD(n));
    setHr(String(n.getHours() % 12 || 12));
    setMin(String(Math.floor(n.getMinutes() / 5) * 5));
    setAp(n.getHours() < 12 ? 'AM' : 'PM');
  };

  useEffect(() => {
    setCols((prev) => {
      const next = { ...prev };
      let changed = false;
      MTY.forEach((t) => {
        const cleaned = prev[t].map((l) => {
          if (l.item && !cfg.itemsAll.find((x) => x.id === l.item && !x.is_deleted)) {
            changed = true;
            return blank();
          }
          return l;
        });
        next[t] = cleaned.length ? cleaned : [blank()];
      });
      return changed ? next : prev;
    });
  }, [cfg.itemsAll]);

  const resetForm = () => {
    setEditingDoc(null);
    setCols({
      Production: [blank()],
      Consumption: [blank()],
      Wastage: [blank()],
    });
    setRefVal('');
    setNoteVal('');
  };

  const updateLine = (type, idx, patch) => {
    setCols((prev) => {
      const list = prev[type].slice();
      list[idx] = { ...list[idx], ...patch };
      return { ...prev, [type]: list };
    });
  };

  const addBlankLine = (type) => {
    setCols((prev) => ({ ...prev, [type]: [...prev[type], blank()] }));
  };

  const removeLine = (type, idx) => {
    setCols((prev) => {
      const list = prev[type].slice();
      list.splice(idx, 1);
      if (!list.length) list.push(blank());
      return { ...prev, [type]: list };
    });
  };

  const addItemToCol = (targetType, itemObj, lineIdx = null) => {
    setCols((prev) => {
      const list = prev[targetType].slice();
      let idx = lineIdx;
      if (idx == null || idx < 0 || idx >= list.length) {
        idx = list.findIndex((x) => !x.item);
      }
      const nextLine = {
        item: itemObj.id,
        q: idx >= 0 && list[idx]?.q ? list[idx].q : '',
        u: defUnit(itemObj, cfg),
      };
      if (idx >= 0) {
        list[idx] = nextLine;
      } else {
        list.push(nextLine);
      }
      return { ...prev, [targetType]: list };
    });
  };

  const startEditDoc = (doc) => {
    setEditingDoc({ id: doc.id, no: doc.no, type: doc.type });
    const t = new Date(doc.ts0);
    const h = t.getHours();
    setDateStr(isoD(t));
    setHr(String(h % 12 || 12));
    setMin(String(t.getMinutes()));
    setAp(h < 12 ? 'AM' : 'PM');
    setRefVal(doc.ref || '');
    setNoteVal(doc.note || '');
    setByVal(doc.by === '—' ? '' : doc.by || '');

    setCols({
      Production: [blank()],
      Consumption: [blank()],
      Wastage: [blank()],
      [doc.type]: doc.lines.map((l) => ({
        item: l.item,
        q: String(l.q),
        u: l.u,
        h: l.h,
        rule: l.cv && l.cv.rule ? l.cv.rule.id : undefined,
        orig: l,
      })),
    });
    setMode('edit');
  };

  const handleSave = async () => {
    if (nTs == null) return setMsg({ text: 'Pick a date.', ok: false });
    const made = [];

    for (const t of MTY) {
      if (editingDoc && editingDoc.type !== t) continue;
      const out = [];
      for (const [i, l] of cols[t].entries()) {
        const q = parseFloat(l.q);
        const has = String(l.q).trim() !== '';
        const where = `${t} line ${i + 1}: `;
        if (!l.item) {
          if (has) return setMsg({ text: `${where}select an item.`, ok: false });
          continue;
        }
        if (!has) {
          if (editingDoc) {
            return setMsg({
              text: `${where}enter a quantity or remove the line.`,
              ok: false,
            });
          }
          continue;
        }
        const it = cfg.itemsAll.find((x) => x.id === l.item);
        const u = (l.u || '').trim();
        if (!Number.isFinite(q) || q <= 0) {
          return setMsg({
            text: `${where}enter a quantity above zero.`,
            ok: false,
          });
        }
        if (!u) return setMsg({ text: `${where}choose a unit.`, ok: false });

        const o = l.orig;
        if (
          o &&
          o.q === q &&
          o.u === u &&
          (o.h == null || String(o.h) === String(l.h)) &&
          (!o.cv || !o.cv.rule || o.cv.rule.id === l.rule)
        ) {
          out.push(o);
          continue;
        }
        const hrs = l.h == null ? shiftHours : parseFloat(l.h);
        const rid = lRule(l, cfg.itemsAll);
        const r = toBase(it.measure, q, u, rid, hrs, cfg);
        if (!r.ok) {
          return setMsg({ text: `${where}${r.why}.`, ok: false });
        }
        out.push({
          item: it.id,
          name: itemLabel(it, cfg),
          measure: it.measure,
          q,
          u,
          b: r.b,
          bu: r.bu,
          ...(rateF(it.measure, u) ? { h: hrs } : {}),
          ...(it.measure === 'fries' ? { cv: convOf(r.b, rid, u, cfg) } : {}),
        });
      }
      if (out.length) made.push({ type: t, lines: out });
    }

    if (!made.length) {
      return setMsg({ text: 'Select an item and type a quantity.', ok: false });
    }

    const head = {
      ts0: nTs,
      ref: refVal.trim().slice(0, 40),
      by: byVal.trim().slice(0, 60) || '—',
      note: noteVal.trim().slice(0, 200),
    };

    setSaving(true);
    try {
      if (editingDoc) {
        const res = await entriesService.updateEntry(editingDoc.id, {
          ...head,
          lines: made[0].lines,
        });
        if (res.all) setDocs(res.all);
        resetForm();
        setMsg({ text: `Updated ${res.data.no}.`, ok: true });
      } else {
        const res = await entriesService.createEntries({
          ...head,
          documents: made,
        });
        if (res.all) setDocs(res.all);
        resetForm();
        setMsg({
          text: `Saved ${(res.data || []).map((d) => d.no).join(', ')}.`,
          ok: true,
        });
      }
    } catch (err) {
      setMsg({ text: err.message, ok: false });
    } finally {
      setSaving(false);
    }
  };

  const filteredDocs = useMemo(() => {
    return docs
      .filter((d) => {
        if (filtType !== 'All' && d.type !== filtType) return false;
        if (!onlySelectedShift) return true;
        if (!currentPostInfo) return false;
        const p = postInfo(d.ts0, shifts);
        return (
          p.shift === currentPostInfo.shift &&
          Number(p.biz) === Number(currentPostInfo.biz)
        );
      })
      .sort(
        (a, b) => postInfo(b.ts0, shifts).post - postInfo(a.ts0, shifts).post
      );
  }, [docs, filtType, onlySelectedShift, currentPostInfo, shifts]);

  const listingTotals = useMemo(() => {
    const packs = {};
    filteredDocs.forEach((d) =>
      d.lines.forEach((l) => {
        if (l.measure !== 'fries' || l.b == null) return;
        const c =
          l.cv && l.cv.pkts != null ? l.cv : convOf(l.b, null, l.u, cfg);
        if (!c || c.pkts == null) return;
        const k = `${d.type}|${c.packet}|${c.box}`;
        const o =
          packs[k] ||
          (packs[k] = {
            type: d.type,
            packet: c.packet,
            box: c.box,
            pkts: 0,
            bx: 0,
          });
        o.pkts += c.pkts;
        o.bx += c.bx;
      })
    );
    const g = aggDocs(filteredDocs, shifts);
    return { g, packs };
  }, [filteredDocs, shifts, cfg]);

  const renderLinePreview = (type, idx, l, it) => {
    if (!it) return null;
    const u = (l.u || '').trim();
    const fr = it.measure === 'fries';
    const c = fr ? rulesFor(u, cfg) : [];
    const curRule = fr ? ruleFor(u, lRule(l, cfg.itemsAll), cfg) : null;
    const q = parseFloat(l.q);
    const hasQ = String(l.q).trim() !== '';

    let statusNode = null;
    if (hasQ) {
      if (!Number.isFinite(q) || q <= 0) {
        statusNode = <span className="up-bad">Enter a number above zero</span>;
      } else if (!u) {
        statusNode = <span className="up-bad">Choose a unit</span>;
      } else {
        const hrs = l.h == null ? shiftHours : parseFloat(l.h);
        const rid = lRule(l, cfg.itemsAll);
        const r = toBase(it.measure, q, u, rid, hrs, cfg);
        if (!r.ok) {
          statusNode = <span className="up-bad">{r.why}</span>;
        } else {
          const conv = fr ? convOf(r.b, rid, u, cfg) : null;
          const pc = pcsOf(it, r.b, u, rid, cfg);
          statusNode = (
            <span>
              = <b>{baseTxt(it.measure, r.b, u)}</b>
              {fr && (
                <>
                  {conv && conv.pkts != null ? (
                    <> = {convTxt(conv)}</>
                  ) : (
                    <>
                      {' '}
                      ·{' '}
                      <span className="up-bad">
                        set the packet weight in Configuration
                      </span>
                    </>
                  )}
                </>
              )}
              {it.weight > 0 && r.bu !== 'kg' && (
                <> · weighs {fnum(+(r.b * it.weight).toFixed(3))} kg</>
              )}
              {pc != null && (
                <>
                  {' '}
                  · <b>{fnum(pc)}</b> pieces
                </>
              )}
            </span>
          );
        }
      }
    }

    if (!statusNode && !curRule) return null;

    return (
      <div className="neq">
        {statusNode}
        {curRule && (
          <div style={{ marginTop: 4 }}>
            <select
              aria-label="Box and packet type"
              value={curRule.id}
              onChange={(e) => updateLine(type, idx, { rule: e.target.value })}
            >
              {c.map((r) => (
                <option key={r.id} value={r.id}>
                  1 {r.box} = {r.n} {pl(r.packet, r.n)}
                  {r.kg > 0 ? ' × ' + fnum(r.kg) + ' kg' : ''}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    );
  };

  const renderCellTotal = (m, t) => {
    const v = listingTotals.g.A[m][t];
    if (v == null) return '—';
    return (
      <>
        <b>{baseTxt(m, v)}</b>
        {m === 'fries' &&
          Object.values(listingTotals.packs)
            .filter((o) => o.type === t)
            .map((o, i) => (
              <small key={i} style={{ display: 'block' }}>
                {convTxt(o)}
              </small>
            ))}
      </>
    );
  };

  return (
    <section className="screen on" id="sc-entry">
      <div className="sh">
        <div>
          <h1>Data entry</h1>
          <p>
            Use Edit to enter production, consumption and wastage, or View listings
            to see and change saved entries.
          </p>
        </div>
        <div className="meta">
          <button type="button" className="btn sm" onClick={onGoConfig}>
            Items, shifts and units ›
          </button>
          <span>
            {docs.length} saved entr{docs.length === 1 ? 'y' : 'ies'}
          </span>
        </div>
      </div>

      <div className="g12">
        <div className="c12">
          <span className="seg">
            <button
              type="button"
              className={mode === 'edit' ? 'on' : ''}
              onClick={() => setMode('edit')}
            >
              Edit
            </button>
            <button
              type="button"
              className={mode === 'view' ? 'on' : ''}
              onClick={() => setMode('view')}
            >
              View listings
            </button>
          </span>
        </div>

        <div className="card c12" id="nTop">
          <div className="eform" style={{ margin: 0 }}>
            <label>
              Date
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
              />
            </label>
            <label>
              Shift
              <select
                value={selectedShiftId}
                onChange={(e) => {
                  const h = shGet(e.target.value, shifts)?.start ?? 6;
                  setHr(String(h % 12 || 12));
                  setMin('0');
                  setAp(h < 12 ? 'AM' : 'PM');
                }}
              >
                {shifts.map((x) => (
                  <option key={x.id} value={x.id}>
                    Shift {shN(x.id, shifts)} · {shLab(x.id, shifts)}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="btn sm" onClick={setNow}>
              Use current time
            </button>
          </div>
          <div className="note" style={{ fontSize: 12.5 }}>
            {currentPostInfo ? (
              <>
                Business day <b>{dstr(currentPostInfo.biz)}</b> · Shift{' '}
                <b>{shN(currentPostInfo.shift, shifts)}</b> (
                {shLab(currentPostInfo.shift, shifts)})
                {currentPostInfo.late && (
                  <>
                    {' '}
                    ·{' '}
                    <span className="chipx k-w">
                      After midnight: posted at {h12(shGet(shifts[0]?.id, shifts)?.start ?? 6)} on{' '}
                      {dsh(new Date(currentPostInfo.post))}
                    </span>
                  </>
                )}
              </>
            ) : (
              'Pick a date.'
            )}
          </div>
        </div>

        {mode === 'edit' && (
          <div className="c12" id="nEdit">
            <div className="card">
              <div className="eform" style={{ margin: 0 }}>
                <label>
                  Time
                  <span className="tm">
                    <select value={hr} onChange={(e) => setHr(e.target.value)}>
                      {hrOpts().map(([v, t]) => (
                        <option key={v} value={v}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <select value={min} onChange={(e) => setMin(e.target.value)}>
                      {minOptions.map(([v, t]) => (
                        <option key={v} value={v}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <select value={ap} onChange={(e) => setAp(e.target.value)}>
                      <option>AM</option>
                      <option>PM</option>
                    </select>
                  </span>
                </label>
                <label>
                  Reference / batch
                  <input
                    placeholder="Optional"
                    style={{ width: 150 }}
                    value={refVal}
                    onChange={(e) => setRefVal(e.target.value)}
                  />
                </label>
                <label>
                  Entered by
                  <input
                    placeholder="Name"
                    style={{ width: 150 }}
                    value={byVal}
                    onChange={(e) => setByVal(e.target.value)}
                  />
                </label>
                <label>
                  Remarks
                  <input
                    placeholder="Optional"
                    style={{ width: 230 }}
                    value={noteVal}
                    onChange={(e) => setNoteVal(e.target.value)}
                  />
                </label>
              </div>
            </div>

            {editingDoc && (
              <div className="note" style={{ fontSize: 13, margin: '10px 0 0' }}>
                Editing <b>{editingDoc.no}</b>{' '}
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => {
                    resetForm();
                    setMsg({ text: '', ok: true });
                  }}
                >
                  Cancel editing
                </button>
              </div>
            )}

            <div className="ncols">
              {MTY.map((t) => {
                const colDisabled = Boolean(editingDoc && editingDoc.type !== t);
                const optsBase = typeItems(t, activeItems);

                return (
                  <div
                    key={t}
                    className={`card ncol ${colDisabled ? 'off' : ''}`}
                    data-t={t}
                  >
                    <h3>{t}</h3>
                    <div className="nrows">
                      {cols[t].map((l, idx) => {
                        const it = l.item
                          ? cfg.itemsAll.find((x) => x.id === l.item)
                          : null;
                        const opts = optsBase.slice();
                        if (it && !opts.some((x) => x.id === it.id)) opts.push(it);
                        const itemOptions = opts.map((x) => ({
                          value: x.id,
                          label: `${x.code || ''} · ${itemLabel(x, cfg)}`,
                        }));

                        const unitNames = it ? unitList(it, cfg) : [];
                        const extraFlow =
                          it && it.measure !== 'fries'
                            ? Object.keys(FLOWU[it.measure] || {}).concat(
                                ruleNames(it, cfg)
                              )
                            : [];
                        const flatUnits = [...new Set([...unitNames, ...extraFlow])];
                        if (l.u && !flatUnits.includes(l.u) && it?.id !== 'oil') {
                          flatUnits.push(l.u);
                        }

                        return (
                          <div className="nrow" key={idx}>
                            <SearchableItemSelect
                              value={l.item}
                              options={itemOptions}
                              placeholder="Select item…"
                              ariaLabel={`${t} item`}
                              onChange={(val) => {
                                const picked = cfg.itemsAll.find((x) => x.id === val);
                                updateLine(t, idx, {
                                  item: val,
                                  u: picked ? defUnit(picked, cfg) : '',
                                  rule: undefined,
                                  orig: undefined,
                                });
                              }}
                              onNewItem={() =>
                                setItemDialog({
                                  open: true,
                                  defaultHead: t,
                                  targetCol: t,
                                  targetIdx: idx,
                                })
                              }
                            />

                            <input
                              type="number"
                              step="any"
                              min="0"
                              placeholder="Quantity"
                              aria-label="Quantity"
                              value={l.q}
                              onChange={(e) =>
                                updateLine(t, idx, { q: e.target.value })
                              }
                            />

                            {!it ? (
                              <select aria-label="Unit" disabled>
                                <option>Unit</option>
                              </select>
                            ) : it.measure === 'other' && !it.id.startsWith('oil') ? (
                              <input
                                aria-label="Unit"
                                value={l.u}
                                onChange={(e) =>
                                  updateLine(t, idx, { u: e.target.value })
                                }
                              />
                            ) : (
                              <select
                                aria-label="Unit"
                                value={l.u}
                                onChange={(e) =>
                                  updateLine(t, idx, { u: e.target.value })
                                }
                              >
                                {it.measure === 'fries' && it.id !== 'oil' ? (
                                  <>
                                    <optgroup label="Weight">
                                      {Object.keys(
                                        utab(MKIND[it.measure], cfg.units)
                                      ).map((n) => (
                                        <option key={n} value={n}>
                                          {n}
                                        </option>
                                      ))}
                                    </optgroup>
                                    <optgroup label="Boxes">
                                      {[
                                        ...new Set([
                                          'Box',
                                          'Carton',
                                          'Master carton',
                                          'Case',
                                          'Crate',
                                          'Tray',
                                          'Pallet',
                                          ...cfg.rules.map((r) => r.box),
                                        ]),
                                      ].map((n) => (
                                        <option key={n} value={n}>
                                          {n}
                                        </option>
                                      ))}
                                    </optgroup>
                                    <optgroup label="Packets">
                                      {[
                                        ...new Set([
                                          'Packet',
                                          'Pouch',
                                          'Bag',
                                          'Sachet',
                                          'Pack',
                                          'Tub',
                                          ...cfg.rules.map((r) => r.packet),
                                        ]),
                                      ].map((n) => (
                                        <option key={n} value={n}>
                                          {n}
                                        </option>
                                      ))}
                                    </optgroup>
                                  </>
                                ) : (
                                  flatUnits.map((n) => (
                                    <option key={n} value={n}>
                                      {n}
                                    </option>
                                  ))
                                )}
                              </select>
                            )}

                            <button
                              type="button"
                              className="btn sm"
                              title="Remove"
                              onClick={() => removeLine(t, idx)}
                            >
                              ✕
                            </button>

                            {it && rateF(it.measure, l.u) && (
                              <label className="nhr">
                                Hours{' '}
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  max="24"
                                  style={{ width: 80 }}
                                  value={l.h == null ? shiftHours : l.h}
                                  onChange={(e) =>
                                    updateLine(t, idx, { h: e.target.value })
                                  }
                                />
                              </label>
                            )}

                            {renderLinePreview(t, idx, l, it)}
                          </div>
                        );
                      })}
                    </div>

                    {!colDisabled && (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => addBlankLine(t)}
                      >
                        ＋ Add another item
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="rbar" style={{ margin: '12px 0' }}>
              <button
                type="button"
                className="btn pri"
                disabled={saving}
                onClick={handleSave}
              >
                {saving
                  ? 'Saving…'
                  : editingDoc
                    ? 'Save changes'
                    : 'Save entry'}
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  resetForm();
                  setMsg({ text: '', ok: true });
                }}
              >
                Clear
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() =>
                  setItemDialog({
                    open: true,
                    defaultHead: editingDoc ? editingDoc.type : 'Production',
                    targetCol: editingDoc ? editingDoc.type : null,
                    targetIdx: null,
                  })
                }
              >
                ＋ New item
              </button>
              <span
                className={`dlab ${msg.ok ? 'ok' : ''}`}
                role="status"
              >
                {msg.text}
              </span>
            </div>
          </div>
        )}

        {mode === 'view' && (
          <div className="card c12" id="nView">
            <h3>All listings</h3>
            <div className="sub">
              Every entry you saved · newest first
            </div>
            <div className="rbar" style={{ margin: '8px 0' }}>
              <label>
                Type{' '}
                <select
                  value={filtType}
                  onChange={(e) => setFiltType(e.target.value)}
                >
                  <option>All</option>
                  <option>Production</option>
                  <option>Consumption</option>
                  <option>Wastage</option>
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  style={{ minWidth: 0 }}
                  checked={onlySelectedShift}
                  onChange={(e) => setOnlySelectedShift(e.target.checked)}
                />{' '}
                Only the date and shift above
              </label>
              <button
                type="button"
                className="btn sm"
                onClick={() =>
                  saveCSV('data-entries.csv', [
                    [
                      'Entry no',
                      'Type',
                      'Business date',
                      'Shift',
                      'Posted date',
                      'Posted time',
                      'Item',
                      'Quantity',
                      'Unit',
                      'Base quantity',
                      'Base unit',
                      'Packets',
                      'Packet type',
                      'Boxes',
                      'Box type',
                      'Reference',
                      'Entered by',
                      'Remarks',
                    ],
                    ...docs
                      .slice()
                      .sort((a, b) => a.ts0 - b.ts0)
                      .flatMap((d) => {
                        const p = postInfo(d.ts0, shifts);
                        const pd = new Date(p.post);
                        return d.lines.map((l) => [
                          d.no,
                          d.type,
                          isoD(p.biz),
                          p.shift,
                          isoD(pd),
                          t12(hhmm(pd)),
                          l.name,
                          l.q,
                          l.u + (l.h ? ` x ${l.h} h` : ''),
                          l.b == null ? '' : +Number(l.b).toFixed(4),
                          l.bu,
                          l.cv && l.cv.pkts != null
                            ? +Number(l.cv.pkts).toFixed(4)
                            : '',
                          l.cv ? l.cv.packet : '',
                          l.cv && l.cv.bx != null
                            ? +Number(l.cv.bx).toFixed(4)
                            : '',
                          l.cv ? l.cv.box : '',
                          d.ref,
                          d.by,
                          d.note,
                        ]);
                      }),
                  ])
                }
              >
                ⬇ Entries CSV
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={async () => {
                  if (!docs.length) {
                    return setMsg2({ text: 'There is nothing to delete.', ok: false });
                  }
                  if (
                    !window.confirm(
                      `Delete all ${docs.length} saved entries?`
                    )
                  ) {
                    return;
                  }
                  try {
                    await entriesService.deleteAllEntries();
                    setDocs([]);
                    setMsg2({ text: 'All entries deleted.', ok: true });
                  } catch (err) {
                    setMsg2({ text: err.message, ok: false });
                  }
                }}
              >
                Delete all entries
              </button>
              <span className={`dlab ${msg2.ok ? 'ok' : ''}`}>{msg2.text}</span>
            </div>

            <div className="tw scroll" style={{ maxHeight: 460 }}>
              <table className="t" id="nReg">
                <thead>
                  <tr>
                    <th>Day and shift</th>
                    <th>Type</th>
                    <th>Item</th>
                    <th className="r">Quantity</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredDocs.length ? (
                    filteredDocs.flatMap((d) => {
                      const p = postInfo(d.ts0, shifts);
                      const n = d.lines.length;
                      const extra = [
                        d.ref ? 'Ref ' + d.ref : '',
                        d.by && d.by !== '—' ? 'By ' + d.by : '',
                        d.note || '',
                      ]
                        .filter(Boolean)
                        .join(', ');
                      return d.lines.map((l, i) => (
                        <tr
                          key={`${d.id}-${i}`}
                          className={i === 0 ? 'ent' : undefined}
                        >
                          {i === 0 && (
                            <>
                              <td rowSpan={n}>
                                <b>
                                  {dsh(p.biz)}, Shift {shN(p.shift, shifts)}
                                </b>
                                <small>
                                  {t12(hhmm(new Date(p.post)))}
                                  {p.late ? ' on ' + dsh(new Date(p.post)) : ''} ·{' '}
                                  {d.no}
                                </small>
                                {extra && <small>{extra}</small>}
                              </td>
                              <td rowSpan={n}>
                                <span
                                  className={`chipx ${
                                    d.type === 'Production'
                                      ? 'k-ok'
                                      : d.type === 'Wastage'
                                        ? 'k-c'
                                        : 'k-i'
                                  }`}
                                >
                                  {d.type}
                                </span>
                              </td>
                            </>
                          )}
                          <td>{l.name}</td>
                          <td className="r num">
                            <b>{fnum(l.q)}</b> {l.u}
                            {l.h ? ` × ${fnum(l.h)} h` : ''}
                            {convTxt(l.cv) && <small>{convTxt(l.cv)}</small>}
                          </td>
                          {i === 0 && (
                            <td rowSpan={n} className="act">
                              <button
                                type="button"
                                className="btn sm"
                                onClick={() => startEditDoc(d)}
                              >
                                Edit
                              </button>{' '}
                              <button
                                type="button"
                                className="btn sm"
                                onClick={async () => {
                                  if (
                                    !window.confirm(
                                      'Delete this entry?'
                                    )
                                  ) {
                                    return;
                                  }
                                  try {
                                    if (editingDoc && editingDoc.id === d.id) {
                                      resetForm();
                                    }
                                    const res = await entriesService.deleteEntry(d.id);
                                    if (res.all) setDocs(res.all);
                                    setMsg2({ text: 'Entry deleted.', ok: true });
                                  } catch (err) {
                                    setMsg2({ text: err.message, ok: false });
                                  }
                                }}
                              >
                                Delete
                              </button>
                            </td>
                          )}
                        </tr>
                      ));
                    })
                  ) : (
                    <tr>
                      <td colSpan="5">
                        No entries saved yet. Add them under Edit.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <h4 style={{ margin: '14px 0 4px', fontSize: 13.5 }}>
              Totals of the entries listed above
            </h4>
            <div className="tw">
              <table className="t">
                <thead>
                  <tr>
                    <th>Measure</th>
                    <th className="r">Production</th>
                    <th className="r">Consumption</th>
                    <th className="r">Wastage</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['potato', 'Potato'],
                    ['water', 'Water'],
                    ['power', 'Electricity'],
                    ['fries', 'Finished fries'],
                  ].map(([m, n]) => (
                    <tr key={m}>
                      <td>
                        <b>{n}</b>
                      </td>
                      {MTY.map((t) => (
                        <td key={t} className="r num">
                          {renderCellTotal(m, t)}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {Object.values(listingTotals.g.O).map((o, idx) => (
                    <tr key={idx}>
                      <td>
                        <b>{o.name}</b> <small>{o.type}</small>
                      </td>
                      <td className="r num" colSpan="3">
                        {fnum(o.sum)} {o.u} ({o.n} line{o.n === 1 ? '' : 's'})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <ItemDialog
        open={itemDialog.open}
        itemId={null}
        defaultHead={itemDialog.defaultHead}
        cfg={cfg}
        docs={docs}
        onClose={() =>
          setItemDialog({
            open: false,
            defaultHead: 'Production',
            targetCol: null,
            targetIdx: null,
          })
        }
        onSaved={async (saved) => {
          await refreshConfig();
          if (saved) {
            const targetCol = editingDoc
              ? editingDoc.type
              : itemDialog.targetCol || headOf(saved);
            addItemToCol(targetCol, saved, itemDialog.targetIdx);
            setMsg({ text: 'Item added.', ok: true });
            setOkDialog({
              open: true,
              text: `${saved.code} · ${saved.name}`,
            });
          }
        }}
      />

      <MessageDialog
        open={okDialog.open}
        message={okDialog.text}
        onClose={() => setOkDialog({ open: false, text: '' })}
      />
    </section>
  );
}
