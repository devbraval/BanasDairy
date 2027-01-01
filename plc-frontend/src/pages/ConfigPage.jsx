import React, { useMemo, useState } from 'react';
import { ItemDialog, MessageDialog } from '../components/ItemDialog';
import PlcTagsAdminPanel from '../components/PlcTagsAdminPanel';
import { usePlc } from '../hooks/usePlc';
import { configService } from '../services/configService';
import {
  IHEADS,
  KBASE,
  MLAB,
  dayStart,
  defUnit,
  fF,
  fnum,
  h12,
  h24,
  headOf,
  hrOpts,
  itemG,
  itemLabel,
  itemRule,
  minOpts,
  pl,
  postInfo,
  ratioMap,
  ruleTxt,
  shEnd,
  shLab,
  shN,
  shOf,
  szTxt,
  unitOf,
  utab,
  wtTxt,
} from '../utils/conversions';

export default function ConfigPage() {
  const { shifts, cfg, docs, refreshConfig } = usePlc();

  const [tab, setTab] = useState('items');
  const [msg, setMsg] = useState({ text: '', bad: false });

  /* Item Master filters + dialogs */
  const [fItem, setFItem] = useState('');
  const [fHead, setFHead] = useState('');
  const [itemDialog, setItemDialog] = useState({ open: false, itemId: null });
  const [okDialog, setOkDialog] = useState({ open: false, text: '' });

  /* Rule Master form state */
  const [rEd, setREd] = useState(null);
  const [rBox, setRBox] = useState('Box');
  const [rBoxNew, setRBoxNew] = useState('');
  const [rN, setRN] = useState('');
  const [rPkt, setRPkt] = useState('Packet');
  const [rPktNew, setRPktNew] = useState('');
  const [rSize, setRSize] = useState('');
  const [rUnit, setRUnit] = useState('kg');
  const [rDen, setRDen] = useState('1');
  const [fRule, setFRule] = useState('');

  /* Shifts form state */
  const [fShift, setFShift] = useState('');
  const [shName, setShName] = useState('');
  const [shH, setShH] = useState('12');
  const [shP, setShP] = useState('PM');
  const [tryHr, setTryHr] = useState('12');
  const [tryMin, setTryMin] = useState('30');
  const [tryAp, setTryAp] = useState('AM');

  /* Units form + converter state */
  const [cu, setCu] = useState('mass');
  const [fUnit, setFUnit] = useState('');
  const [fUtype, setFUtype] = useState('');
  const [uVal, setUVal] = useState('1');
  const [uFrom, setUFrom] = useState('kg');
  const [uTo, setUTo] = useState('MT');
  const [uEd, setUEd] = useState(null);
  const [uName, setUName] = useState('');
  const [uFactor, setUFactor] = useState('');

  const say = (text, bad = false) => setMsg({ text, bad });

  const activeItems = useMemo(
    () => cfg.itemsAll.filter((i) => !i.is_deleted),
    [cfg.itemsAll]
  );
  const deletedCount = useMemo(
    () => cfg.itemsAll.filter((i) => i.is_deleted).length,
    [cfg.itemsAll]
  );

  const primaryRule = useMemo(() => {
    const r = cfg.rules.find((x) => x.id === cfg.primary) || cfg.rules[0] || {
      box: 'Box',
      packet: 'Packet',
      n: 10,
      kg: 2.5,
    };
    return { box: r.box, packet: r.packet, n: r.n, kg: r.kg > 0 ? r.kg : 2.5 };
  }, [cfg.rules]);

  const boxes = useMemo(() => {
    const s = new Set(['Box', 'Carton', 'Master carton', 'Case', 'Crate', 'Tray', 'Pallet']);
    cfg.rules.forEach((r) => s.add(r.box));
    return [...s];
  }, [cfg.rules]);

  const pkts = useMemo(() => {
    const s = new Set(['Packet', 'Pouch', 'Bag', 'Sachet', 'Pack', 'Tub']);
    cfg.rules.forEach((r) => s.add(r.packet));
    return [...s];
  }, [cfg.rules]);

  const filteredItems = useMemo(() => {
    const q = fItem.trim().toLowerCase();
    return activeItems
      .filter((it) => {
        if (fHead && headOf(it) !== fHead) return false;
        if (!q) return true;
        const searchable = [
          headOf(it),
          it.code || '',
          it.name,
          MLAB[it.measure] || '',
          defUnit(it, cfg),
        ]
          .join(' ')
          .toLowerCase();
        return searchable.includes(q);
      })
      .sort((a, b) => IHEADS.indexOf(headOf(a)) - IHEADS.indexOf(headOf(b)));
  }, [activeItems, fItem, fHead, cfg]);

  const filteredRules = useMemo(() => {
    const q = fRule.trim().toLowerCase();
    if (!q) return cfg.rules;
    return cfg.rules.filter((r) =>
      `${r.box} ${r.n} ${r.packet} ${r.unit} ${r.kg}`.toLowerCase().includes(q)
    );
  }, [cfg.rules, fRule]);

  const filteredShifts = useMemo(() => {
    const q = fShift.trim().toLowerCase();
    if (!q) return shifts;
    return shifts.filter((s) =>
      `${s.name} ${h12(s.start)} ${h12(shEnd(s.id, shifts))}`
        .toLowerCase()
        .includes(q)
    );
  }, [shifts, fShift]);

  const unitsList = useMemo(() => cfg.units[cu] || [], [cfg.units, cu]);
  const filteredUnits = useMemo(() => {
    const q = fUnit.trim().toLowerCase();
    return unitsList.filter((u) => {
      const kindLbl = u.is_builtin ? 'Ready-made' : 'Yours';
      if (fUtype && kindLbl !== fUtype) return false;
      if (!q) return true;
      return `${u.name} ${fF(u.factor)} ${kindLbl}`.toLowerCase().includes(q);
    });
  }, [unitsList, fUnit, fUtype]);

  const unitNames = useMemo(() => unitsList.map((u) => u.name), [unitsList]);
  const effectiveUFrom = unitNames.includes(uFrom) ? uFrom : unitNames[0] || '';
  const effectiveUTo = unitNames.includes(uTo)
    ? uTo
    : unitNames[1] || unitNames[0] || '';

  const convResult = useMemo(() => {
    const v = parseFloat(uVal);
    const t = utab(cu, cfg.units);
    if (!Number.isFinite(v) || t[effectiveUFrom] == null || t[effectiveUTo] == null) {
      return '';
    }
    return `${fnum(v)} ${effectiveUFrom} = ${fF((v * t[effectiveUFrom]) / t[effectiveUTo])} ${effectiveUTo}`;
  }, [uVal, cu, cfg.units, effectiveUFrom, effectiveUTo]);

  const tryShiftInfo = useMemo(() => {
    const h = h24(tryHr, tryAp);
    const p = postInfo(new Date(2026, 0, 15, h, Number(tryMin)).getTime(), shifts);
    return p;
  }, [tryHr, tryAp, tryMin, shifts]);

  const rm = useMemo(() => ratioMap(cfg.itemsAll), [cfg.itemsAll]);
  const massUnitNames = useMemo(() => Object.keys(utab('mass', cfg.units)), [cfg.units]);
  const volUnitNames = useMemo(() => Object.keys(utab('volume', cfg.units)), [cfg.units]);
  const isVolRuleUnit = utab('volume', cfg.units)[rUnit] != null;

  const resetRuleForm = () => {
    setREd(null);
    setRBox(boxes[0] || 'Box');
    setRBoxNew('');
    setRN('');
    setRPkt(pkts[0] || 'Packet');
    setRPktNew('');
    setRSize('');
    setRUnit('kg');
    setRDen('1');
  };

  const handleSaveRule = async () => {
    const box = rBox === '__new' ? rBoxNew.trim() : rBox;
    const pkt = rPkt === '__new' ? rPktNew.trim() : rPkt;
    const n = Number(rN);
    const size = parseFloat(rSize);
    const den = parseFloat(rDen);
    if (!box || !pkt) return say('Type a box type and a packet type.', true);
    if (!(Number.isInteger(n) && n > 0)) {
      return say('Packets in 1 box must be a whole number, 1 or more.', true);
    }
    if (!(size > 0)) return say('Enter what one packet weighs or holds.', true);
    if (isVolRuleUnit && !(den > 0)) {
      return say('Enter the density (kg per litre).', true);
    }
    const kg = isVolRuleUnit
      ? size * (utab('volume', cfg.units)[rUnit] || 1) * den
      : size * (utab('mass', cfg.units)[rUnit] || 1);
    const payload = {
      box,
      packet: pkt,
      n,
      kg,
      size,
      unit: rUnit,
      den: isVolRuleUnit ? den : null,
    };
    try {
      const was = rEd;
      if (was) await configService.updateRule(was, payload);
      else await configService.createRule(payload);
      resetRuleForm();
      await refreshConfig();
      say(was ? 'Rule saved.' : 'Rule added.');
    } catch (err) {
      say(err.message, true);
    }
  };

  const handleDeleteItem = async (it) => {
    if (activeItems.length < 2) return say('Keep at least one item.', true);
    if (!window.confirm('Delete ' + itemLabel(it, cfg) + '?')) return;
    try {
      await configService.deleteItem(it.id);
      await refreshConfig();
      say('Item deleted.');
    } catch (err) {
      say(err.message, true);
    }
  };

  const handleRestoreItems = async () => {
    try {
      await configService.restoreItems();
      await refreshConfig();
      say('Deleted items restored.');
    } catch (err) {
      say(err.message, true);
    }
  };

  const handleShiftUpdate = async (nextList) => {
    try {
      await configService.updateShifts(nextList);
      await refreshConfig();
      say('Shift saved.');
    } catch (err) {
      say(err.message, true);
    }
  };

  const resetUnitForm = () => {
    setUEd(null);
    setUName('');
    setUFactor('');
  };

  const handleSaveUnit = async () => {
    const n = uName.trim();
    const f = parseFloat(uFactor);
    if (!n) return say('Type a unit name.', true);
    if (!(f > 0)) return say('"1 unit equals" must be a number above zero.', true);
    try {
      const was = uEd;
      if (was != null) {
        await configService.updateUnit(was, { name: n, factor: f });
      } else {
        await configService.createUnit({ kind: cu, name: n, factor: f });
      }
      resetUnitForm();
      await refreshConfig();
      say(
        (was != null ? 'Unit updated: ' : 'Unit added: ') +
          `1 ${n} = ${fF(f)} ${KBASE[cu]}.`
      );
    } catch (err) {
      say(err.message, true);
    }
  };

  return (
    <section className="screen on" id="sc-config">
      <div className="sh">
        <div>
          <h1>Configuration</h1>
          <p>
            Item, Rule, Shift, Unit and Rate masters: add, view, edit and delete.
          </p>
        </div>
        <div className="meta">
          {tab === 'items' && (
            <button
              type="button"
              className="btn pri"
              onClick={() => setItemDialog({ open: true, itemId: null })}
            >
              ＋ Add item
            </button>
          )}
          <span className={`dlab ${msg.bad ? '' : 'ok'}`}>{msg.text}</span>
        </div>
      </div>

      <div className="rbar" style={{ margin: '0 0 12px' }}>
        <span className="seg" id="cTabs">
          {[
            ['items', 'Item Master'],
            ['rules', 'Rule Master'],
            ['shift', 'Shifts'],
            ['units', 'Units'],
            ['rates', 'Plant Rates'],
            ['tags', 'PLC Tags'],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={tab === k ? 'on' : ''}
              onClick={() => setTab(k)}
            >
              {lbl}
            </button>
          ))}
        </span>
      </div>

      <div className="g12">
        {tab === 'units' && (
          <div className="card c12">
            <h3>Unit conversion: potato, water and electricity</h3>
            <div className="sub">
              Every unit is converted to one base unit: kg for potato, litres for
              water, kWh for electricity. Add your own units if one is missing.
            </div>
            <div className="rbar" style={{ margin: '10px 0 4px' }}>
              <span className="seg">
                {[
                  ['mass', 'Potato · weight'],
                  ['volume', 'Water · volume'],
                  ['energy', 'Electricity · energy'],
                ].map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    className={cu === k ? 'on' : ''}
                    onClick={() => {
                      setCu(k);
                      resetUnitForm();
                    }}
                  >
                    {lbl}
                  </button>
                ))}
              </span>
            </div>

            <div className="g12" style={{ marginTop: 6 }}>
              <div style={{ gridColumn: 'span 7', minWidth: 0 }}>
                <div className="rbar" style={{ margin: '10px 0 0' }}>
                  <input
                    type="search"
                    placeholder="Search units"
                    aria-label="Search units"
                    value={fUnit}
                    onChange={(e) => setFUnit(e.target.value)}
                  />
                  <select
                    aria-label="Filter by type"
                    value={fUtype}
                    onChange={(e) => setFUtype(e.target.value)}
                  >
                    <option value="">All types</option>
                    <option value="Ready-made">Ready-made</option>
                    <option value="Yours">Yours</option>
                  </select>
                </div>
                <div className="tw scroll" style={{ maxHeight: 330 }}>
                  <table className="t">
                    <thead>
                      <tr>
                        <th>Unit</th>
                        <th className="r">1 unit equals ({KBASE[cu]})</th>
                        <th className="r">1 {KBASE[cu]} equals</th>
                        <th>Type</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUnits.map((u) => (
                        <tr key={u.id}>
                          <td>
                            <b>{u.name}</b>
                          </td>
                          <td className="r num">
                            {fF(u.factor)} {KBASE[cu]}
                          </td>
                          <td className="r num">
                            {fF(1 / u.factor)} {u.name}
                          </td>
                          <td>
                            <span className={`chipx ${u.is_builtin ? 'k-n' : 'k-i'}`}>
                              {u.is_builtin ? 'Ready-made' : 'Yours'}
                            </span>
                          </td>
                          <td>
                            {!u.is_builtin ? (
                              <>
                                <button
                                  type="button"
                                  className="btn sm"
                                  onClick={() => {
                                    setUEd(u.id);
                                    setUName(u.name);
                                    setUFactor(String(u.factor));
                                  }}
                                >
                                  Edit
                                </button>{' '}
                                <button
                                  type="button"
                                  className="btn sm"
                                  onClick={async () => {
                                    if (!window.confirm('Delete this unit?'))
                                      return;
                                    try {
                                      await configService.deleteUnit(u.id);
                                      resetUnitForm();
                                      await refreshConfig();
                                      say('Unit deleted.');
                                    } catch (err) {
                                      say(err.message, true);
                                    }
                                  }}
                                >
                                  Delete
                                </button>
                              </>
                            ) : (
                              <small>Locked</small>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div style={{ gridColumn: 'span 5', minWidth: 0 }}>
                <h4 style={{ margin: '0 0 2px', fontSize: 13.5 }}>Convert a value</h4>
                <div className="eform" style={{ marginTop: 6 }}>
                  <label>
                    Value
                    <input
                      type="number"
                      step="any"
                      value={uVal}
                      style={{ width: 110 }}
                      onChange={(e) => setUVal(e.target.value)}
                    />
                  </label>
                  <label>
                    From
                    <select
                      value={effectiveUFrom}
                      onChange={(e) => setUFrom(e.target.value)}
                    >
                      {unitNames.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    To
                    <select
                      value={effectiveUTo}
                      onChange={(e) => setUTo(e.target.value)}
                    >
                      {unitNames.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div style={{ fontWeight: 700, fontSize: 15, margin: '4px 0 14px' }}>
                  {convResult}
                </div>
                <div className="note" style={{ margin: '0 0 12px' }}>
                  {cu === 'mass'
                    ? 'Data entry also offers kg/h: kg = rate × hours.'
                    : cu === 'volume'
                      ? 'Data entry also offers m³/h: litres = rate × hours × 1000.'
                      : ''}
                </div>

                <h4 style={{ margin: '0 0 2px', fontSize: 13.5 }}>
                  {uEd != null ? `Edit unit: ${uName}` : 'Add your own unit'}
                </h4>
                <div className="eform" style={{ marginTop: 6 }}>
                  <label>
                    Unit name
                    <input
                      placeholder="e.g. Tanker"
                      style={{ width: 130 }}
                      value={uName}
                      onChange={(e) => setUName(e.target.value)}
                    />
                  </label>
                  <label>
                    1 unit equals ({KBASE[cu]})
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="e.g. 10000"
                      style={{ width: 130 }}
                      value={uFactor}
                      onChange={(e) => setUFactor(e.target.value)}
                    />
                  </label>
                  <button type="button" className="btn pri" onClick={handleSaveUnit}>
                    {uEd != null ? 'Save changes' : '＋ Add unit'}
                  </button>
                  {uEd != null && (
                    <button
                      type="button"
                      className="btn sm"
                      onClick={resetUnitForm}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'shift' && (
          <div className="card c12">
            <h3>Shifts</h3>
            <div className="sub">
              The first shift in the list starts the working day, and each shift ends
              when the next one starts. Change a name, From or To time in the table to
              save it. Changing To also moves the next shift’s From.
            </div>
            <div className="rbar" style={{ margin: '10px 0 0' }}>
              <input
                type="search"
                placeholder="Search shifts"
                aria-label="Search shifts"
                value={fShift}
                onChange={(e) => setFShift(e.target.value)}
              />
            </div>
            <div className="tw">
              <table className="t">
                <thead>
                  <tr>
                    <th>Shift</th>
                    <th>From</th>
                    <th>To</th>
                    <th className="r">Hours</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredShifts.map((x, idx) => {
                    const a = x.start;
                    const e = shEnd(x.id, shifts);
                    return (
                      <tr key={x.id}>
                        <td>
                          <input
                            className="cinp"
                            defaultValue={x.name}
                            maxLength={20}
                            style={{ width: 120 }}
                            aria-label="Shift name"
                            onBlur={(ev) => {
                              const nextName = ev.target.value.trim();
                              if (!nextName || nextName === x.name) return;
                              handleShiftUpdate(
                                shifts.map((v) =>
                                  v.id === x.id ? { ...v, name: nextName } : v
                                )
                              );
                            }}
                          />
                          {idx === 0 && <small>starts the day</small>}
                        </td>
                        <td>
                          <span className="tm" style={{ display: 'flex', gap: 6 }}>
                            <select
                              className="cinp"
                              value={String(a % 12 || 12)}
                              onChange={(ev) => {
                                const nextStart = h24(
                                  ev.target.value,
                                  a < 12 ? 'AM' : 'PM'
                                );
                                handleShiftUpdate(
                                  shifts.map((v) =>
                                    v.id === x.id ? { ...v, start: nextStart } : v
                                  )
                                );
                              }}
                            >
                              {hrOpts().map(([v, t]) => (
                                <option key={v} value={v}>
                                  {t}:00
                                </option>
                              ))}
                            </select>
                            <select
                              className="cinp"
                              value={a < 12 ? 'AM' : 'PM'}
                              onChange={(ev) => {
                                const nextStart = h24(
                                  String(a % 12 || 12),
                                  ev.target.value
                                );
                                handleShiftUpdate(
                                  shifts.map((v) =>
                                    v.id === x.id ? { ...v, start: nextStart } : v
                                  )
                                );
                              }}
                            >
                              <option>AM</option>
                              <option>PM</option>
                            </select>
                          </span>
                        </td>
                        <td>
                          <span className="tm" style={{ display: 'flex', gap: 6 }}>
                            <select
                              className="cinp"
                              aria-label="End hour"
                              value={String(e % 12 || 12)}
                              onChange={(ev) => {
                                const end = h24(ev.target.value, e < 12 ? 'AM' : 'PM');
                                const n = shifts.length;
                                const i = shifts.findIndex((v) => v.id === x.id);
                                const nx = shifts[(i + 1) % n];
                                const d = (end - a + 24) % 24;
                                const max =
                                  n > 2 ? (shifts[(i + 2) % n].start - a + 24) % 24 : 24;
                                if (n > 1 && !(d > 0 && d < max)) {
                                  return say(
                                    `Shift ${shN(x.id, shifts)} must end after it starts and before shift ${shN(nx.id, shifts)} ends.`,
                                    true
                                  );
                                }
                                handleShiftUpdate(
                                  shifts.map((v) =>
                                    v.id === nx.id ? { ...v, start: end } : v
                                  )
                                );
                              }}
                            >
                              {hrOpts().map(([v, t]) => (
                                <option key={v} value={v}>
                                  {t}:00
                                </option>
                              ))}
                            </select>
                            <select
                              className="cinp"
                              aria-label="End AM or PM"
                              value={e < 12 ? 'AM' : 'PM'}
                              onChange={(ev) => {
                                const end = h24(String(e % 12 || 12), ev.target.value);
                                const n = shifts.length;
                                const i = shifts.findIndex((v) => v.id === x.id);
                                const nx = shifts[(i + 1) % n];
                                const d = (end - a + 24) % 24;
                                const max =
                                  n > 2 ? (shifts[(i + 2) % n].start - a + 24) % 24 : 24;
                                if (n > 1 && !(d > 0 && d < max)) {
                                  return say(
                                    `Shift ${shN(x.id, shifts)} must end after it starts and before shift ${shN(nx.id, shifts)} ends.`,
                                    true
                                  );
                                }
                                handleShiftUpdate(
                                  shifts.map((v) =>
                                    v.id === nx.id ? { ...v, start: end } : v
                                  )
                                );
                              }}
                            >
                              <option>AM</option>
                              <option>PM</option>
                            </select>
                          </span>
                        </td>
                        <td className="r num">{(e - a + 24) % 24 || 24} h</td>
                        <td>
                          <button
                            type="button"
                            className="btn sm"
                            onClick={async () => {
                              if (!window.confirm(`Delete shift ${shN(x.id, shifts)}?`))
                                return;
                              try {
                                await configService.deleteShift(x.id);
                                await refreshConfig();
                                say('Shift deleted.');
                              } catch (err) {
                                say(err.message, true);
                              }
                            }}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="eform">
              <label>
                New shift name
                <input
                  maxLength={20}
                  placeholder="e.g. D"
                  style={{ width: 130 }}
                  value={shName}
                  onChange={(e) => setShName(e.target.value)}
                />
              </label>
              <label>
                Starts at
                <span className="tm" style={{ display: 'flex', gap: 6 }}>
                  <select
                    className="cinp"
                    value={shH}
                    onChange={(e) => setShH(e.target.value)}
                  >
                    {hrOpts().map(([v, t]) => (
                      <option key={v} value={v}>
                        {t}:00
                      </option>
                    ))}
                  </select>
                  <select
                    className="cinp"
                    value={shP}
                    onChange={(e) => setShP(e.target.value)}
                  >
                    <option>AM</option>
                    <option>PM</option>
                  </select>
                </span>
              </label>
              <button
                type="button"
                className="btn pri"
                onClick={async () => {
                  const n = shName.trim();
                  if (!n) return say('Type a shift name.', true);
                  try {
                    await configService.createShift({
                      name: n,
                      start: h24(shH, shP),
                    });
                    setShName('');
                    await refreshConfig();
                    say('Shift added.');
                  } catch (err) {
                    say(err.message, true);
                  }
                }}
              >
                ＋ Add shift
              </button>
            </div>

            <div className="note">
              The working day starts at <b>{h12(dayStart(shifts))}</b>.
              {dayStart(shifts)
                ? ` Entries made after 12:00 AM and before ${h12(dayStart(shifts))} count in the previous day's shift ${shN(shOf(0, shifts), shifts)} and are posted once at ${h12(dayStart(shifts))}.`
                : ''}
            </div>

            <div className="eform">
              <label>
                Try a time
                <span className="tm">
                  <select value={tryHr} onChange={(e) => setTryHr(e.target.value)}>
                    {hrOpts().map(([v, t]) => (
                      <option key={v} value={v}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <select
                    value={tryMin}
                    onChange={(e) => setTryMin(e.target.value)}
                  >
                    {minOpts().map(([v, t]) => (
                      <option key={v} value={v}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <select value={tryAp} onChange={(e) => setTryAp(e.target.value)}>
                    <option>AM</option>
                    <option>PM</option>
                  </select>
                </span>
              </label>
              <div style={{ fontWeight: 700, padding: '8px 0' }}>
                Shift <b>{shN(tryShiftInfo.shift, shifts)}</b> (
                {shLab(tryShiftInfo.shift, shifts)})
                {tryShiftInfo.late && (
                  <>
                    {' '}
                    ·{' '}
                    <span className="chipx k-w">
                      posted at {h12(dayStart(shifts))} to the previous day
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'rules' && (
          <div className="card c12">
            <h3>Rule Master</h3>
            <div className="sub">
              1 box = how many packets, and what one packet weighs. The rule marked
              &quot;Use in report&quot; converts French fries into boxes.
            </div>
            <div className="eform">
              <label>
                Box type
                <select
                  style={{ minWidth: 150 }}
                  value={rBox}
                  onChange={(e) => setRBox(e.target.value)}
                >
                  {boxes.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                  <option value="__new">＋ Add new…</option>
                </select>
              </label>
              {rBox === '__new' && (
                <label>
                  New box type
                  <input
                    maxLength={30}
                    style={{ width: 150 }}
                    value={rBoxNew}
                    onChange={(e) => setRBoxNew(e.target.value)}
                  />
                </label>
              )}
              <label>
                Packets in 1 box
                <input
                  type="number"
                  min="1"
                  step="1"
                  style={{ width: 110 }}
                  value={rN}
                  onChange={(e) => setRN(e.target.value)}
                />
              </label>
              <label>
                Packet type
                <select
                  style={{ minWidth: 150 }}
                  value={rPkt}
                  onChange={(e) => setRPkt(e.target.value)}
                >
                  {pkts.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                  <option value="__new">＋ Add new…</option>
                </select>
              </label>
              {rPkt === '__new' && (
                <label>
                  New packet type
                  <input
                    maxLength={30}
                    style={{ width: 150 }}
                    value={rPktNew}
                    onChange={(e) => setRPktNew(e.target.value)}
                  />
                </label>
              )}
              <label>
                One packet weighs / holds
                <input
                  type="number"
                  min="0"
                  step="any"
                  style={{ width: 130 }}
                  value={rSize}
                  onChange={(e) => setRSize(e.target.value)}
                />
              </label>
              <label>
                Unit
                <select value={rUnit} onChange={(e) => setRUnit(e.target.value)}>
                  <optgroup label="Weight">
                    {massUnitNames.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Volume">
                    {volUnitNames.map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>
              {isVolRuleUnit && (
                <label>
                  Density (kg per litre)
                  <input
                    type="number"
                    min="0"
                    step="any"
                    style={{ width: 110 }}
                    value={rDen}
                    onChange={(e) => setRDen(e.target.value)}
                  />
                </label>
              )}
              <button type="button" className="btn pri" onClick={handleSaveRule}>
                {rEd ? 'Save changes' : '＋ Add rule'}
              </button>
              {rEd && (
                <button type="button" className="btn sm" onClick={resetRuleForm}>
                  Cancel
                </button>
              )}
            </div>

            <div className="rbar" style={{ margin: '10px 0 0' }}>
              <input
                type="search"
                placeholder="Search rules"
                aria-label="Search rules"
                value={fRule}
                onChange={(e) => setFRule(e.target.value)}
              />
            </div>

            <div className="tw">
              <table className="t">
                <thead>
                  <tr>
                    <th>Rule</th>
                    <th className="r">Packets per box</th>
                    <th className="r">One packet</th>
                    <th className="r">Box weight</th>
                    <th>Report uses</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredRules.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <b>1 {r.box}</b> = <b>{r.n}</b> {pl(r.packet, r.n)}
                      </td>
                      <td className="r num">{r.n}</td>
                      <td className="r num">{szTxt(r, cfg.units)}</td>
                      <td className="r num">
                        {r.kg > 0 ? fnum(r.n * r.kg) + ' kg' : '—'}
                      </td>
                      <td>
                        <label>
                          <input
                            type="radio"
                            name="rPrim"
                            checked={r.id === cfg.primary}
                            onChange={async () => {
                              try {
                                await configService.setPrimaryRule(r.id);
                                await refreshConfig();
                                say('Primary report rule updated.');
                              } catch (err) {
                                say(err.message, true);
                              }
                            }}
                          />{' '}
                          Use in report
                        </label>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn sm"
                          onClick={() => {
                            setREd(r.id);
                            setRBox(r.box);
                            setRN(String(r.n));
                            setRPkt(r.packet);
                            setRUnit(r.unit || 'kg');
                            setRSize(String(r.size || r.kg || ''));
                            setRDen(String(r.den || 1));
                          }}
                        >
                          Edit
                        </button>{' '}
                        <button
                          type="button"
                          className="btn sm"
                          onClick={async () => {
                            if (!window.confirm('Delete this packaging rule?')) return;
                            try {
                              await configService.deleteRule(r.id);
                              resetRuleForm();
                              await refreshConfig();
                              say('Rule deleted.');
                            } catch (err) {
                              say(err.message, true);
                            }
                          }}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'rates' && (
          <div className="card c12">
            <h3>Plant Cost Rates</h3>
            <div className="sub">
              Used for Conversion Cost calculations on the 3D Plant and Day Report.
            </div>
            <div className="tw">
              <table className="t">
                <thead>
                  <tr>
                    <th>Utility / Input</th>
                    <th>Unit</th>
                    <th className="r">Rate</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {(cfg.ratesList || []).map((r) => (
                    <tr key={r.key}>
                      <td>
                        <b>{r.label}</b>
                      </td>
                      <td>{r.unit}</td>
                      <td className="r num">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          className="cinp"
                          style={{ width: 120, textAlign: 'right' }}
                          defaultValue={r.rate}
                          aria-label={`${r.label} rate`}
                          onBlur={async (ev) => {
                            const val = parseFloat(ev.target.value);
                            if (!Number.isFinite(val) || val < 0 || val === Number(r.rate)) {
                              return;
                            }
                            try {
                              await configService.updateRate(r.key, val);
                              await refreshConfig();
                              say(`${r.label} rate saved.`);
                            } catch (err) {
                              say(err.message, true);
                            }
                          }}
                        />
                      </td>
                      <td>
                        <small style={{ color: 'var(--text3)' }}>Saves on blur / Enter</small>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'items' && (
          <div className="card c12">
            <h3>Item Master</h3>
            <div className="sub">
              Every item used in Data Entry, grouped as Production, Consumption and
              Wastage.
            </div>
            <div className="rbar" style={{ margin: '10px 0 0' }}>
              <input
                type="search"
                placeholder="Search items"
                aria-label="Search items"
                value={fItem}
                onChange={(e) => setFItem(e.target.value)}
              />
              <select
                aria-label="Filter by header"
                value={fHead}
                onChange={(e) => setFHead(e.target.value)}
              >
                <option value="">All headers</option>
                <option value="Production">Production</option>
                <option value="Consumption">Consumption</option>
                <option value="Wastage">Wastage</option>
              </select>
              {deletedCount > 0 && (
                <button
                  type="button"
                  className="btn sm"
                  onClick={handleRestoreItems}
                >
                  Restore deleted items ({deletedCount})
                </button>
              )}
            </div>

            <div className="tw">
              <table className="t">
                <thead>
                  <tr>
                    <th>Header</th>
                    <th>Code</th>
                    <th>Item</th>
                    <th>Measured as</th>
                    <th>Unit</th>
                    <th>Box rule</th>
                    <th>Packet</th>
                    <th className="r">Weight of 1 unit</th>
                    <th className="r">Used for 1 kg fries</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.map((it) => {
                    const u = unitOf(it);
                    const w = u === 'kg' ? 1 : it.weight;
                    const R = rm[it.id];
                    const h = headOf(it);
                    const g = itemG(it, cfg);
                    const ir = itemRule(it, cfg.rules);
                    return (
                      <tr key={it.id}>
                        <td>
                          <span
                            className={`chipx ${
                              h === 'Production'
                                ? 'k-ok'
                                : h === 'Wastage'
                                  ? 'k-c'
                                  : 'k-i'
                            }`}
                          >
                            {h}
                          </span>
                        </td>
                        <td>{it.code || ''}</td>
                        <td>
                          <b>{it.name}</b>
                        </td>
                        <td>{MLAB[it.measure]}</td>
                        <td>{defUnit(it, cfg)}</td>
                        <td>{ir ? ruleTxt(ir) : '—'}</td>
                        <td>
                          {[
                            g && (it.measure === 'potato' || it.measure === 'fries')
                              ? wtTxt(g)
                              : '',
                            it.pcs > 0 ? `${it.pcs} pcs` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </td>
                        <td className="r num">
                          {it.id === 'fries' && primaryRule.kg > 0
                            ? `${fnum(primaryRule.kg)} kg × ${primaryRule.n} = ${fnum(
                                primaryRule.kg * primaryRule.n
                              )} kg box`
                            : w > 0
                              ? `${fnum(w)} kg`
                              : '—'}
                        </td>
                        <td className="r num">{R > 0 ? `${R} ${u}` : '—'}</td>
                        <td>
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() =>
                              setItemDialog({ open: true, itemId: it.id })
                            }
                          >
                            Edit
                          </button>{' '}
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => handleDeleteItem(it)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'tags' && (
          <div className="c12">
            <PlcTagsAdminPanel onNotify={say} />
          </div>
        )}
      </div>

      <ItemDialog
        open={itemDialog.open}
        itemId={itemDialog.itemId}
        cfg={cfg}
        docs={docs}
        onClose={() => setItemDialog({ open: false, itemId: null })}
        onSaved={async (saved, wasEdit) => {
          await refreshConfig();
          say(wasEdit ? 'Item saved.' : 'Item added.');
          if (!wasEdit && saved) {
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
