import React, { useMemo, useState } from 'react';
import ScadaDiagrams2D from '../components/ScadaDiagrams2D';
import { usePlc } from '../hooks/usePlc';
import { plcService } from '../services/plcService';

function fmtNum(val, dec = 2) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) {
    return '—';
  }
  return Number(val).toFixed(dec);
}

function fmtScale(val) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) {
    return '—';
  }
  const n = Number(val);
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

const COL_1 = [
  {
    key: 'steam',
    shortLabel: 'Steam',
    title: 'Steam Network & Condensate',
    accent: '#e0533d',
    rows: [
      { tag: 'TT-05', desc: 'Steam Line Main Header Temp', scl: 'TT_05SCL', sch: 'TT_05SCH', valKey: 'tt_05_c', src: 'scaled', flt: 'TT_05_FLT', unit: '°C', dec: 1 },
      { tag: 'PT-05', desc: 'Steam Main Header Pressure', scl: 'PT_05SCL', sch: 'PT_05SCH', valKey: 'pt_05_bar', src: 'scaled', flt: 'PT_05_FLT', unit: 'Bar', dec: 2 },
      { tag: 'PT-06', desc: 'Steam Accumulator Pressure', scl: 'PT_06SCL', sch: 'PT_06SCH', valKey: 'pt_06_bar', src: 'scaled', flt: 'PT_06_FLT', unit: 'Bar', dec: 2 },
      { tag: 'PT-07', desc: 'FF Dryer Steam Pressure', scl: 'PT_07SCL', sch: 'PT_07SCH', valKey: 'pt_07_bar', src: 'scaled', flt: 'PT_07_FLT', unit: 'Bar', dec: 2 },
      { tag: 'PT-09', desc: 'Blancher / Cooker Steam Pressure', scl: 'PT_09SCL', sch: 'PT_09SCH', valKey: 'pt_09_bar', src: 'scaled', flt: 'PT_09_FLT', unit: 'Bar', dec: 2 },
      { tag: 'PT-10', desc: 'Fryer Blancher Steam Pressure', scl: 'PT_10SCL', sch: 'PT_10SCH', valKey: 'pt_10_bar', src: 'scaled', flt: 'PT_10_FLT', unit: 'Bar', dec: 2 },
      { tag: 'FT-01', desc: 'HP Steam Line Flow', scl: 'FT_01SCL', sch: 'FT_01SCH', valKey: 'ft1_sai', src: 'values', flt: 'FT_01_FLT', unit: 'kg/hr', dec: 0 },
      { tag: 'FT-02', desc: 'Condensate Line Flow', scl: 'FT_02SCL', sch: 'FT_02SCH', valKey: 'ft2_sai', src: 'values', flt: 'FT_02_FLT', unit: 'Ltr/hr', dec: 0 },
    ],
  },
  {
    key: 'hotwater',
    shortLabel: 'HOT WATER SYSTEM',
    title: 'Hot Water System',
    accent: '#f08a24',
    rows: [
      { tag: 'TT-06', desc: 'PHE Outlet Temperature', scl: 'TT_06SCL', sch: 'TT_06SCH', valKey: 'tt_06_c', src: 'scaled', flt: 'TT_06_FLT', unit: '°C', dec: 1 },
    ],
  },
];

const COL_2 = [
  {
    key: 'filtrate',
    shortLabel: 'FILTERATE WATER',
    title: 'Filterate Water',
    accent: '#20a37a',
    rows: [
      { tag: 'TT-01', desc: 'Filtrate Header Temperature', scl: 'TT_01SCL', sch: 'TT_01SCH', valKey: 'tt_01_c', src: 'scaled', flt: 'TT_01_FLT', unit: '°C', dec: 1 },
      { tag: 'PT-01', desc: 'Filtrate Header Pressure', scl: 'PT_01SCL', sch: 'PT_01SCH', valKey: 'pt_01_bar', src: 'scaled', flt: 'PT_01_FLT', unit: 'Bar', dec: 2 },
      { tag: 'FT-03', desc: 'Raw Water Flow', scl: 'FT_03SCL', sch: 'FT_03SCH', valKey: 'ft3_sai', src: 'values', flt: 'FT_03_FLT', unit: 'm³/h', dec: 2 },
    ],
  },
  {
    key: 'softwater',
    shortLabel: 'SOFT WATER',
    title: 'Soft Water System',
    accent: '#1aa3e8',
    rows: [
      { tag: 'TT-02', desc: 'Soft Water Temperature', scl: 'TT_02SCL', sch: 'TT_02SCH', valKey: 'tt_02_c', src: 'scaled', flt: 'TT_02_FLT', unit: '°C', dec: 1 },
      { tag: 'PT-02', desc: 'Soft Water Pressure', scl: 'PT_02SCL', sch: 'PT_02SCH', valKey: 'pt_02_bar', src: 'scaled', flt: 'PT_02_FLT', unit: 'Bar', dec: 2 },
      { tag: 'FT-04', desc: 'Soft Water Flow', scl: 'FT_04SCL', sch: 'FT_04SCH', valKey: 'ft4_sai', src: 'values', flt: 'FT_04_FLT', unit: 'm³/h', dec: 2 },
    ],
  },
  {
    key: 'compressor',
    shortLabel: 'COMPRESSOR AIR',
    title: 'Compressor Air',
    accent: '#64748b',
    rows: [
      { tag: 'PT-04', desc: 'Air Line Header Pressure', scl: 'PT_04SCL', sch: 'PT_04SCH', valKey: 'pt_04_bar', src: 'scaled', flt: 'PT_04_FLT', unit: 'Bar', dec: 2 },
      { tag: 'FT-06', desc: 'Air Line Flow', scl: 'FT_06SCL', sch: 'FT_06SCH', valKey: 'ft6_sai', src: 'values', flt: 'FT_06_FLT', unit: 'Nm³/h', dec: 1 },
    ],
  },
];

const COL_3 = [
  {
    key: 'chilled',
    shortLabel: 'CHILLED WATER',
    title: 'Chilled Water',
    accent: '#2f80ed',
    rows: [
      { tag: 'TT-03', desc: 'Chilled Water Header Temp', scl: 'TT_03SCL', sch: 'TT_03SCH', valKey: 'tt_03_c', src: 'scaled', flt: 'TT_03_FLT', unit: '°C', dec: 1 },
      { tag: 'TT-04', desc: 'Retrograder Header Temp', scl: 'TT_04SCL', sch: 'TT_04SCH', valKey: 'tt_04_c', src: 'scaled', flt: 'TT_04_FLT', unit: '°C', dec: 1 },
      { tag: 'PT-03', desc: 'Chilled Water Pressure', scl: 'PT_03SCL', sch: 'PT_03SCH', valKey: 'pt_03_bar', src: 'scaled', flt: 'PT_03_FLT', unit: 'Bar', dec: 2 },
      { tag: 'FT-07', desc: 'Chilled Water Flow', scl: 'FT_07SCL', sch: 'FT_07SCH', valKey: 'ft7_sai', src: 'values', flt: 'FT_07_FLT', unit: 'm³/h', dec: 2 },
      { tag: 'FT-05', desc: 'RO Water Flow', scl: 'FT_05SCL', sch: 'FT_05SCH', valKey: 'ft5_sai', src: 'values', flt: 'FT_05_FLT', unit: 'm³/h', dec: 2 },
    ],
  },
  {
    key: 'oil',
    shortLabel: 'VEGITABLE OIL PIPE',
    title: 'Vegitable Oil Pipe',
    accent: '#e2b012',
    rows: [
      { tag: 'TT-07', desc: 'Oil Tank Temp (FF Line)', scl: 'TT_07SCL', sch: 'TT_07SCH', valKey: 'tt_07_c', src: 'scaled', flt: 'TT_07_FLT', unit: '°C', dec: 1 },
      { tag: 'TT-08', desc: 'Oil Tank Temp (SP Line)', scl: 'TT_08SCL', sch: 'TT_08SCH', valKey: 'tt_08_c', src: 'scaled', flt: 'TT_08_FLT', unit: '°C', dec: 1 },
      { tag: 'FT-08', desc: 'Veg Oil Flow (FF Line)', scl: 'FT_08SCL', sch: 'FT_08SCH', valKey: 'ft8_sai', src: 'values', flt: 'FT_08_FLT', unit: 'm³/h', dec: 4 },
      { tag: 'FT-09', desc: 'Veg Oil Flow (SP Line)', scl: 'FT_09SCL', sch: 'FT_09SCH', valKey: 'ft9_sai', src: 'values', flt: 'FT_09_FLT', unit: 'm³/h', dec: 4 },
    ],
  },
];

const ALL_COLUMNS = [COL_1, COL_2, COL_3];
const ALL_SECTIONS = [...COL_1, ...COL_2, ...COL_3];

const DIAGRAM_TABS = [
  { key: 'compressor', label: 'COMPRESSOR AIR' },
  { key: 'hotwater', label: 'HOT WATER SYSTEM' },
  { key: 'filtrate', label: 'FILTERATE WATER' },
  { key: 'softwater', label: 'SOFT WATER' },
  { key: 'peelwaste', label: 'PEEL WEAST PIPE LINE' },
  { key: 'chilled', label: 'CHILLED WATER' },
  { key: 'oil', label: 'VEGITABLE OIL PIPE' },
];

function SensorSectionCard({
  section,
  scaled,
  values,
  scaling,
  faults,
  sensorScales,
  editingTag,
  focusField,
  draftMin,
  draftMax,
  setDraftMin,
  setDraftMax,
  savingScale,
  onStartEdit,
  onSaveScale,
  onResetScale,
  onCancelEdit,
}) {
  const getScale = (tagName) => {
    if (!tagName) return null;
    if (scaling && scaling[tagName] !== undefined) return scaling[tagName];
    const lk = tagName.toLowerCase();
    return values && values[lk] !== undefined ? values[lk] : null;
  };

  const toDbTag = (tagLabel) => tagLabel.replace('-', '_').toUpperCase();

  return (
    <div
      className="ov-card"
      style={{ borderTop: `3px solid ${section.accent}` }}
    >
      <div className="ov-card-hd">
        <span className="ov-dot" style={{ background: section.accent }} />
        <h3>{section.title}</h3>
      </div>

      <table className="ov-tbl">
        <thead>
          <tr>
            <th>Sensor</th>
            <th className="r" style={{ width: 66 }}>Min</th>
            <th className="r" style={{ width: 66 }}>Max</th>
            <th className="r" style={{ width: 112 }}>Actual Value</th>
          </tr>
        </thead>
        <tbody>
          {section.rows.map((r, idx) => {
            const dbTag = toDbTag(r.tag);
            const override = sensorScales?.[dbTag] || null;
            const minDisplay =
              override?.minScale != null ? override.minScale : getScale(r.scl);
            const maxDisplay =
              override?.maxScale != null ? override.maxScale : getScale(r.sch);
            const isCustom =
              override && (override.minScale != null || override.maxScale != null);
            const isEditing = editingTag === dbTag;

            const rawAct =
              r.src === 'scaled' ? scaled?.[r.valKey] : values?.[r.valKey];
            const actText = fmtNum(rawAct, r.dec);
            const isUnavail = actText === '—';
            const isFault = Boolean(faults?.[r.flt]);
            const actNum = !isUnavail ? Number(rawAct) : null;
            const isBelowMin =
              actNum !== null &&
              minDisplay !== null &&
              minDisplay !== undefined &&
              Number.isFinite(Number(minDisplay)) &&
              actNum < Number(minDisplay);
            const isAboveMax =
              actNum !== null &&
              maxDisplay !== null &&
              maxDisplay !== undefined &&
              Number.isFinite(Number(maxDisplay)) &&
              actNum > Number(maxDisplay);
            const isRowErr = isFault || isBelowMin || isAboveMax;

            return (
              <tr
                key={r.tag}
                className={isRowErr ? 'ov-row-err' : idx % 2 === 1 ? 'ov-row-alt' : ''}
              >
                <td>
                  <div className="ov-name">
                    <span>{r.desc}</span>
                    <span className="ov-tag">{r.tag}</span>
                  </div>
                  {isBelowMin && (
                    <div className="ov-err-txt">
                      Below Min (&lt; {fmtScale(minDisplay)} {r.unit})
                    </div>
                  )}
                  {isAboveMax && (
                    <div className="ov-err-txt">
                      Above Max (&gt; {fmtScale(maxDisplay)} {r.unit})
                    </div>
                  )}
                  {isFault && !isBelowMin && !isAboveMax && (
                    <div className="ov-err-txt">Channel Fault</div>
                  )}
                </td>

                {/* Separate Min column */}
                <td className="r num" style={{ whiteSpace: 'nowrap' }}>
                  {isEditing ? (
                    <input
                      type="number"
                      step="any"
                      autoFocus={focusField === 'min'}
                      className="ov-num-input"
                      value={draftMin}
                      onChange={(e) => setDraftMin(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') onSaveScale(dbTag);
                        if (e.key === 'Escape') onCancelEdit();
                      }}
                      aria-label={`${r.tag} Min`}
                    />
                  ) : (
                    <button
                      type="button"
                      className={`ov-range-btn ${override?.minScale != null ? 'custom' : ''}`}
                      onClick={() => onStartEdit(dbTag, minDisplay, maxDisplay, 'min')}
                      title="Click to edit Min limit"
                    >
                      {fmtScale(minDisplay)}
                    </button>
                  )}
                </td>

                {/* Separate Max column */}
                <td className="r num" style={{ whiteSpace: 'nowrap' }}>
                  {isEditing ? (
                    <input
                      type="number"
                      step="any"
                      autoFocus={focusField === 'max'}
                      className="ov-num-input"
                      value={draftMax}
                      onChange={(e) => setDraftMax(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') onSaveScale(dbTag);
                        if (e.key === 'Escape') onCancelEdit();
                      }}
                      aria-label={`${r.tag} Max`}
                    />
                  ) : (
                    <button
                      type="button"
                      className={`ov-range-btn ${override?.maxScale != null ? 'custom' : ''}`}
                      onClick={() => onStartEdit(dbTag, minDisplay, maxDisplay, 'max')}
                      title="Click to edit Max limit"
                    >
                      {fmtScale(maxDisplay)}
                    </button>
                  )}
                </td>

                <td className="r num" style={{ whiteSpace: 'nowrap' }}>
                  {isEditing ? (
                    <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                      <button
                        type="button"
                        className="ov-btn-save"
                        disabled={savingScale}
                        onClick={() => onSaveScale(dbTag)}
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        className="ov-btn-cancel"
                        disabled={savingScale}
                        onClick={onCancelEdit}
                      >
                        ✕
                      </button>
                      {isCustom && (
                        <button
                          type="button"
                          className="ov-btn-reset"
                          disabled={savingScale}
                          onClick={() => onResetScale(dbTag)}
                          title="Reset to PLC default"
                        >
                          ↺
                        </button>
                      )}
                    </div>
                  ) : isUnavail ? (
                    <span className="ov-unavail">No data</span>
                  ) : (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <span className={`ov-val-pill ${isRowErr ? 'err' : ''}`}>
                        <strong>{actText}</strong>
                        <small>{r.unit}</small>
                      </span>
                      {isCustom && (
                        <button
                          type="button"
                          className="ov-btn-reset"
                          onClick={() => onResetScale(dbTag)}
                          title="Reset to PLC default Min/Max"
                        >
                          ↺
                        </button>
                      )}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function OverviewPage() {
  const { verifiedLive, alarms, loading, sensorScales, setSensorScales } =
    usePlc();

  const [sectionFilter, setSectionFilter] = useState('all');
  const [editingTag, setEditingTag] = useState(null);
  const [focusField, setFocusField] = useState('min');
  const [draftMin, setDraftMin] = useState('');
  const [draftMax, setDraftMax] = useState('');
  const [savingScale, setSavingScale] = useState(false);
  const [scaleMsg, setScaleMsg] = useState({ text: '', ok: true });

  const sensors = verifiedLive?.sensors || null;
  const scaled = sensors?.scaled || {};
  const values = sensors?.values || {};
  const scaling = sensors?.scaling || {};
  const faults = sensors?.faults || {};

  const rangeAlerts = useMemo(() => {
    const alerts = [];
    for (const col of ALL_COLUMNS) {
      for (const sec of col) {
        for (const r of sec.rows) {
          const dbTag = r.tag.replace('-', '_').toUpperCase();
          const ov = sensorScales?.[dbTag] || null;
          const minRaw =
            ov?.minScale != null
              ? ov.minScale
              : scaling?.[r.scl] ?? values?.[r.scl.toLowerCase()];
          const maxRaw =
            ov?.maxScale != null
              ? ov.maxScale
              : scaling?.[r.sch] ?? values?.[r.sch.toLowerCase()];
          const rawAct = r.src === 'scaled' ? scaled?.[r.valKey] : values?.[r.valKey];
          if (rawAct === null || rawAct === undefined || !Number.isFinite(Number(rawAct))) {
            continue;
          }
          const act = Number(rawAct);
          if (minRaw !== null && minRaw !== undefined && Number.isFinite(Number(minRaw)) && act < Number(minRaw)) {
            alerts.push(`${r.desc}: ${act.toFixed(r.dec)} ${r.unit} (below Min ${fmtScale(minRaw)})`);
          } else if (maxRaw !== null && maxRaw !== undefined && Number.isFinite(Number(maxRaw)) && act > Number(maxRaw)) {
            alerts.push(`${r.desc}: ${act.toFixed(r.dec)} ${r.unit} (above Max ${fmtScale(maxRaw)})`);
          }
        }
      }
    }
    return alerts;
  }, [scaled, values, scaling, sensorScales]);

  const pfVal = values.total_power_factor;
  const kwVal = values.kw_active_power ?? values.kw;

  const handleStartEdit = (dbTag, curMin, curMax, field = 'min') => {
    setScaleMsg({ text: '', ok: true });
    setEditingTag(dbTag);
    setFocusField(field);
    setDraftMin(curMin !== null && curMin !== undefined ? String(curMin) : '');
    setDraftMax(curMax !== null && curMax !== undefined ? String(curMax) : '');
  };

  const handleCancelEdit = () => {
    setEditingTag(null);
    setDraftMin('');
    setDraftMax('');
  };

  const handleSaveScale = async (dbTag) => {
    const minVal = draftMin.trim() === '' ? null : Number(draftMin);
    const maxVal = draftMax.trim() === '' ? null : Number(draftMax);
    if (minVal !== null && !Number.isFinite(minVal)) {
      setScaleMsg({ text: 'Min value must be a valid number.', ok: false });
      return;
    }
    if (maxVal !== null && !Number.isFinite(maxVal)) {
      setScaleMsg({ text: 'Max value must be a valid number.', ok: false });
      return;
    }
    if (minVal !== null && maxVal !== null && minVal >= maxVal) {
      setScaleMsg({ text: 'Min must be less than Max.', ok: false });
      return;
    }
    setSavingScale(true);
    try {
      const res = await plcService.updateSensorScale({
        tag: dbTag,
        minScale: minVal,
        maxScale: maxVal,
      });
      if (res?.data) setSensorScales(res.data);
      setEditingTag(null);
      setScaleMsg({ text: `Saved ${dbTag} limits.`, ok: true });
    } catch (err) {
      setScaleMsg({ text: err.message || 'Failed to save limits.', ok: false });
    } finally {
      setSavingScale(false);
    }
  };

  const handleResetScale = async (dbTag) => {
    setSavingScale(true);
    try {
      const res = await plcService.resetSensorScale(dbTag);
      if (res?.data) setSensorScales(res.data);
      if (editingTag === dbTag) setEditingTag(null);
      setScaleMsg({ text: `Reset ${dbTag} to PLC default Min/Max.`, ok: true });
    } catch (err) {
      setScaleMsg({ text: err.message || 'Failed to reset limits.', ok: false });
    } finally {
      setSavingScale(false);
    }
  };

  const filteredSingleSection =
    sectionFilter === 'all'
      ? null
      : ALL_SECTIONS.find((s) => s.key === sectionFilter) || null;

  return (
    <div className="screen on" id="overview-screen" style={{ padding: '12px 18px 20px' }}>
      <style>{`
        .ov-topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 14px;
          margin-bottom: 10px;
          flex-wrap: wrap;
        }
        .ov-title-wrap {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-shrink: 0;
        }
        .ov-topbar h1 {
          font-size: 20px;
          font-weight: 800;
          color: var(--navy2);
          margin: 0;
          letter-spacing: -0.02em;
        }
        .ov-sec-tags {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 6px;
          flex-wrap: wrap;
          margin-left: auto;
        }
        .ov-sec-pill {
          border: 1px solid #d3dce8;
          background: #ffffff;
          color: #334155;
          font-size: 11.5px;
          font-weight: 650;
          padding: 4px 10px;
          border-radius: 999px;
          cursor: pointer;
          transition: all 0.15s;
        }
        .ov-sec-pill:hover {
          border-color: #0d4c82;
          color: #0d4c82;
        }
        .ov-sec-pill.on {
          background: #0d3b6e;
          border-color: #0d3b6e;
          color: #ffffff;
        }
        .ov-msg-pill {
          font-size: 11.5px;
          font-weight: 700;
          padding: 4px 10px;
          border-radius: 999px;
        }
        .ov-msg-pill.ok {
          background: #ecfdf5;
          color: #11742a;
          border: 1px solid #a7f3d0;
        }
        .ov-msg-pill.bad {
          background: #fef2f2;
          color: #991b1b;
          border: 1px solid #fecaca;
        }
        .ov-top-tables {
          display: grid;
          grid-template-columns: 1.35fr 1fr 1fr;
          gap: 10px;
          margin-bottom: 10px;
          align-items: stretch;
        }
        .ov-mini-tbl {
          width: 100%;
          border-collapse: collapse;
          font-size: 11.5px;
        }
        .ov-mini-tbl th {
          background: #f5f9fe;
          color: #475569;
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          padding: 3px 7px;
          border-bottom: 1px solid #e2eaf4;
          text-align: right;
        }
        .ov-mini-tbl th:first-child {
          text-align: left;
        }
        .ov-mini-tbl td {
          padding: 3.5px 8px;
          border-bottom: 1px solid #eff4f9;
          vertical-align: middle;
        }
        .ov-mini-tbl tr:last-child td {
          border-bottom: 0;
        }
        .ov-mini-val {
          font-weight: 750;
          color: #0d4c82;
          background: #eef5fc;
          padding: 1px 6px;
          border-radius: 4px;
          display: inline-block;
          white-space: nowrap;
        }
        .ov-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
          align-items: start;
        }
        .ov-col {
          display: flex;
          flex-direction: column;
          gap: 10px;
          min-width: 0;
        }
        .ov-card {
          background: #fff;
          border: 1px solid #d7e2ee;
          border-radius: 10px;
          overflow: hidden;
          box-shadow: 0 1px 3px rgba(15, 35, 64, 0.05);
        }
        .ov-card-hd {
          background: #f5f9fe;
          border-bottom: 1px solid #e2eaf4;
          padding: 7px 11px;
          display: flex;
          align-items: center;
          gap: 7px;
        }
        .ov-card-hd h3 {
          margin: 0;
          font-size: 13px;
          font-weight: 750;
          color: #0d3b6e;
        }
        .ov-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          flex-shrink: 0;
        }
        .ov-tbl {
          width: 100%;
          border-collapse: collapse;
          font-size: 12px;
        }
        .ov-tbl th {
          text-align: left;
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: #64748b;
          background: #fafcff;
          padding: 4px 8px;
          border-bottom: 1px solid #e5edf5;
        }
        .ov-tbl th.r, .ov-tbl td.r {
          text-align: right;
        }
        .ov-tbl td {
          padding: 5px 8px;
          border-bottom: 1px solid #eff4f9;
          vertical-align: middle;
        }
        .ov-tbl tr:last-child td {
          border-bottom: 0;
        }
        .ov-row-alt {
          background: #fafcff;
        }
        .ov-row-err {
          background: #fef2f2 !important;
        }
        .ov-name {
          display: flex;
          align-items: center;
          gap: 6px;
          font-weight: 600;
          color: #0f2340;
          font-size: 12px;
        }
        .ov-tag {
          font-size: 10px;
          font-weight: 700;
          color: #475569;
          background: #eef3f9;
          padding: 1px 5px;
          border-radius: 4px;
          flex-shrink: 0;
        }
        .ov-err-txt {
          margin-top: 2px;
          font-size: 11px;
          font-weight: 700;
          color: #dc2626;
        }
        .ov-val-pill {
          display: inline-flex;
          align-items: baseline;
          gap: 4px;
          padding: 3px 9px;
          border-radius: 7px;
          background: linear-gradient(135deg, #0d4c82, #1465a8);
          color: #fff;
        }
        .ov-val-pill.err {
          background: linear-gradient(135deg, #dc2626, #b91c1c);
        }
        .ov-val-pill strong {
          font-size: 14px;
          font-weight: 800;
          letter-spacing: -0.01em;
        }
        .ov-val-pill small {
          font-size: 10.5px;
          opacity: 0.9;
          font-weight: 600;
        }
        .ov-unavail {
          color: #94a3b8;
          font-size: 11.5px;
          font-style: italic;
        }
        .ov-range-btn {
          background: #f8fafc;
          border: 1px dashed #cbd5e1;
          border-radius: 6px;
          padding: 2px 7px;
          cursor: pointer;
          color: #475569;
          font-size: 11.5px;
          font-weight: 600;
          min-width: 44px;
        }
        .ov-range-btn.custom {
          background: #eef6fc;
          border: 1px solid #93c5fd;
          color: #0d4c82;
          font-weight: 700;
        }
        .ov-num-input {
          width: 56px;
          padding: 2px 5px;
          border: 1px solid #1aa3e8;
          border-radius: 5px;
          font-size: 11.5px;
          text-align: right;
          font-weight: 700;
          background: #fff;
        }
        .ov-btn-save {
          background: #0d4c82;
          color: #fff;
          border: 0;
          border-radius: 5px;
          padding: 3px 7px;
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
        }
        .ov-btn-cancel {
          background: #e2e8f0;
          color: #334155;
          border: 0;
          border-radius: 5px;
          padding: 3px 6px;
          font-size: 11px;
          cursor: pointer;
        }
        .ov-btn-reset {
          background: transparent;
          border: 0;
          color: #dc2626;
          cursor: pointer;
          font-size: 12px;
          padding: 0 2px;
        }
        @media (max-width: 1220px) {
          .ov-top-tables { grid-template-columns: 1fr; }
          .ov-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 780px) {
          .ov-top-tables { grid-template-columns: 1fr; }
          .ov-grid { grid-template-columns: 1fr; }
        }
      `}</style>

      <div className="ov-topbar">
        <div className="ov-title-wrap">
          <h1>SCADA</h1>
          {scaleMsg.text && (
            <span className={`ov-msg-pill ${scaleMsg.ok ? 'ok' : 'bad'}`}>
              {scaleMsg.text}
            </span>
          )}
        </div>

        <div className="ov-sec-tags">
          <button
            type="button"
            className={`ov-sec-pill ${sectionFilter === 'all' ? 'on' : ''}`}
            onClick={() => setSectionFilter('all')}
          >
            OVERVIEW
          </button>
          {DIAGRAM_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`ov-sec-pill ${sectionFilter === t.key ? 'on' : ''}`}
              onClick={() => setSectionFilter(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="card" style={{ marginBottom: 10, padding: '8px 12px', color: '#475569' }}>
          Connecting to Siemens PLC &amp; PostgreSQL…
        </div>
      )}

      {(alarms.some((a) => a.s === 'c') || rangeAlerts.length > 0) && (
        <div
          className="card"
          role="alert"
          style={{
            marginBottom: 10,
            padding: '8px 12px',
            background: '#fef2f2',
            borderColor: '#fca5a5',
            borderLeft: '4px solid #dc2626',
            color: '#991b1b',
            fontSize: 12,
          }}
        >
          {alarms.some((a) => a.s === 'c') && (
            <div style={{ fontWeight: 700 }}>
              {alarms.find((a) => a.s === 'c').t} — {alarms.find((a) => a.s === 'c').d}
            </div>
          )}
          {rangeAlerts.length > 0 && (
            <div style={{ fontWeight: 700 }}>
              Out of Range ({rangeAlerts.length}): {rangeAlerts.join('  •  ')}
            </div>
          )}
        </div>
      )}

      {/* Top 3 Summary Tables matching SCADA layout: Power Meter | Pressure (Water/Air) | Pressure (Steam) */}
      <div className="ov-top-tables">
        <div className="ov-card" style={{ borderTop: '3px solid #0d3b6e' }}>
          <div className="ov-card-hd" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <span className="ov-dot" style={{ background: '#0d3b6e' }} />
              <h3>Power Meter</h3>
            </div>
            <span className="ov-mini-val num" style={{ fontSize: 11.5 }}>
              P.F. : {pfVal != null ? Number(pfVal).toFixed(2) : '—'}
            </span>
          </div>
          <table className="ov-mini-tbl">
            <thead>
              <tr>
                <th></th>
                <th>R-Y</th>
                <th>Y-B</th>
                <th>B-R</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ fontWeight: 600 }}>Voltage :</td>
                <td className="r num"><span className="ov-mini-val">{values.voltage_p_p != null ? `${Number(values.voltage_p_p).toFixed(1)} V` : '—'}</span></td>
                <td className="r num"><span className="ov-mini-val">{values.voltage_p2_p2 != null ? `${Number(values.voltage_p2_p2).toFixed(1)} V` : '—'}</span></td>
                <td className="r num"><span className="ov-mini-val">{values.voltage_p3_p3 != null ? `${Number(values.voltage_p3_p3).toFixed(1)} V` : '—'}</span></td>
              </tr>
              <tr className="ov-row-alt">
                <td style={{ fontWeight: 600 }}>Current :</td>
                <td className="r num"><span className="ov-mini-val">{values.current_1 != null ? `${Number(values.current_1).toFixed(1)} A` : '—'}</span></td>
                <td className="r num"><span className="ov-mini-val">{values.current_2 != null ? `${Number(values.current_2).toFixed(1)} A` : '—'}</span></td>
                <td className="r num"><span className="ov-mini-val">{values.current_3 != null ? `${Number(values.current_3).toFixed(1)} A` : '—'}</span></td>
              </tr>
              <tr>
                <td style={{ fontWeight: 600 }}>Unbalance V :</td>
                <td className="r num" colSpan={3}>
                  <span className="ov-mini-val">{values.voltage_unbalance_l_n_worst != null ? `${Number(values.voltage_unbalance_l_n_worst).toFixed(2)} %` : '—'}</span>
                </td>
              </tr>
              <tr className="ov-row-alt">
                <td style={{ fontWeight: 600 }}>Unbalance C :</td>
                <td className="r num" colSpan={3}>
                  <span className="ov-mini-val">{values.current_unbalance_worst != null ? `${Number(values.current_unbalance_worst).toFixed(2)} %` : '—'}</span>
                </td>
              </tr>
              <tr>
                <td style={{ fontWeight: 600 }}>Frequency :</td>
                <td className="r num" colSpan={3}>
                  <span className="ov-mini-val">{values.frequncy_pac3200 != null ? `${Number(values.frequncy_pac3200).toFixed(2)} Hz` : '—'}</span>
                </td>
              </tr>
              <tr className="ov-row-alt">
                <td style={{ fontWeight: 600 }}>Power :</td>
                <td className="r num" colSpan={3}>
                  <span className="ov-mini-val" style={{ background: '#0d4c82', color: '#fff' }}>
                    {kwVal != null ? `${Number(kwVal).toFixed(2)} kW` : '—'}
                  </span>
                </td>
              </tr>
              <tr>
                <td style={{ fontWeight: 600 }}>KWH :</td>
                <td className="r num" colSpan={3}>
                  <span className="ov-mini-val">{values.kwh != null ? `${Number(values.kwh).toLocaleString('en-IN')} kWh` : '—'}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="ov-card" style={{ borderTop: '3px solid #20a37a' }}>
          <div className="ov-card-hd">
            <span className="ov-dot" style={{ background: '#20a37a' }} />
            <h3>Pressure</h3>
          </div>
          <table className="ov-mini-tbl">
            <tbody>
              {[
                ['Filtrate Water Pressure :', scaled.pt_01_bar],
                ['Soft Water Pressure :', scaled.pt_02_bar],
                ['Air Compressor Pressure :', scaled.pt_04_bar],
                ['Chilled Water Main Header Pressure :', scaled.pt_03_bar],
              ].map(([lbl, val], idx) => (
                <tr key={lbl} className={idx % 2 === 1 ? 'ov-row-alt' : ''}>
                  <td style={{ fontWeight: 600 }}>{lbl}</td>
                  <td className="r num">
                    <span className="ov-mini-val">
                      {val != null ? `${Number(val).toFixed(2)} Bar` : '—'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="ov-card" style={{ borderTop: '3px solid #e0533d' }}>
          <div className="ov-card-hd">
            <span className="ov-dot" style={{ background: '#e0533d' }} />
            <h3>Pressure</h3>
          </div>
          <table className="ov-mini-tbl">
            <tbody>
              {[
                ['Steam Line Main Header Pressure :', scaled.pt_05_bar],
                ['Steam Inlet Accumulator Pressure :', scaled.pt_06_bar],
                ['Steam Inlet FF Dryer Pressure :', scaled.pt_07_bar],
                ['Steam Inlet FF Defatter Pressure :', scaled.pt_09_bar],
                ['Steam Inlet Fryer Pressure :', scaled.pt_10_bar],
              ].map(([lbl, val], idx) => (
                <tr key={lbl} className={idx % 2 === 1 ? 'ov-row-alt' : ''}>
                  <td style={{ fontWeight: 600 }}>{lbl}</td>
                  <td className="r num">
                    <span className="ov-mini-val">
                      {val != null ? `${Number(val).toFixed(2)} Bar` : '—'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {sectionFilter !== 'all' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ov-card" style={{ padding: 10, borderTop: '3px solid #0d3b6e' }}>
            <ScadaDiagrams2D
              sectionKey={sectionFilter}
              scaled={scaled}
              values={values}
              scaling={scaling}
              faults={faults}
              sensorScales={sensorScales}
            />
          </div>
          {filteredSingleSection && (
            <SensorSectionCard
              section={filteredSingleSection}
              scaled={scaled}
              values={values}
              scaling={scaling}
              faults={faults}
              sensorScales={sensorScales}
              editingTag={editingTag}
              focusField={focusField}
              draftMin={draftMin}
              draftMax={draftMax}
              setDraftMin={setDraftMin}
              setDraftMax={setDraftMax}
              savingScale={savingScale}
              onStartEdit={handleStartEdit}
              onSaveScale={handleSaveScale}
              onResetScale={handleResetScale}
              onCancelEdit={handleCancelEdit}
            />
          )}
        </div>
      ) : (
        <div className="ov-grid">
          {ALL_COLUMNS.map((col, colIdx) => (
            <div className="ov-col" key={colIdx}>
              {col.map((sec) => (
                <SensorSectionCard
                  key={sec.title}
                  section={sec}
                  scaled={scaled}
                  values={values}
                  scaling={scaling}
                  faults={faults}
                  sensorScales={sensorScales}
                  editingTag={editingTag}
                  focusField={focusField}
                  draftMin={draftMin}
                  draftMax={draftMax}
                  setDraftMin={setDraftMin}
                  setDraftMax={setDraftMax}
                  savingScale={savingScale}
                  onStartEdit={handleStartEdit}
                  onSaveScale={handleSaveScale}
                  onResetScale={handleResetScale}
                  onCancelEdit={handleCancelEdit}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
