import React, { useMemo, useState } from 'react';
import ScadaDiagrams2D from '../components/ScadaDiagrams2D';
import { usePlc } from '../hooks/usePlc';
import { plcService } from '../services/plcService';
import {
  EXTRA_ACCENTS,
  KNOWN_SECTION_META,
  canonicalizeTagKey,
  formatSectionTitle,
} from '../utils/tagUtils';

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

const DEFAULT_DIAGRAM_TABS = [
  { key: 'compressor_air', diagramKey: 'compressor', label: 'COMPRESSOR AIR' },
  { key: 'hot_water', diagramKey: 'hotwater', label: 'HOT WATER SYSTEM' },
  { key: 'filtrate_water', diagramKey: 'filtrate', label: 'FILTERATE WATER' },
  { key: 'soft_water', diagramKey: 'softwater', label: 'SOFT WATER' },
  { key: 'peelwaste', diagramKey: 'peelwaste', label: 'PEEL WEAST PIPE LINE' },
  { key: 'chilled_water', diagramKey: 'chilled', label: 'CHILLED WATER' },
  { key: 'vegetable_oil', diagramKey: 'oil', label: 'VEGITABLE OIL PIPE' },
];

const HIDDEN_OVERVIEW_CATEGORIES = new Set([
  'fault',
  'scaling',
  'flow_raw',
  'flow_total',
  'pid',
]);

const HIDDEN_OVERVIEW_SECTIONS = new Set([
  'power_meter',
  'diagnostics',
  'scaling',
  'flow_aux',
  'pressure_aux',
  'pid',
  'other',
]);

function resolveTagReadingValue(tag, live, scaling, sensorScales) {
  const canon = canonicalizeTagKey(tag.canonicalKey || tag.key || tag.tagName);
  const instCanon = canonicalizeTagKey(tag.instrument || tag.tagName);
  const readings = live?.readings || live?.sensors?.readings || null;
  const scaled = live?.sensors?.scaled || {};
  const values = live?.sensors?.values || {};
  const faults = live?.sensors?.faults || {};

  const entry = readings?.[canon] || null;
  const override =
    sensorScales?.[canon] ||
    sensorScales?.[instCanon] ||
    sensorScales?.[canon.replace('_', '-')] ||
    null;

  const minDisplay =
    override?.minScale != null
      ? override.minScale
      : entry?.min != null
        ? entry.min
        : scaling?.[`${instCanon}SCL`] ??
          scaling?.[`${canon}SCL`] ??
          tag.minScale ??
          null;

  const maxDisplay =
    override?.maxScale != null
      ? override.maxScale
      : entry?.max != null
        ? entry.max
        : scaling?.[`${instCanon}SCH`] ??
          scaling?.[`${canon}SCH`] ??
          tag.maxScale ??
          null;

  let rawAct = null;
  let quality = null;

  if (entry) {
    rawAct = entry.value;
    quality = entry.quality;
  } else {
    const lk = (tag.tagKey || canon.toLowerCase());
    if (/^TT_\d+$/i.test(canon) && scaled[`${canon.toLowerCase()}_c`] !== undefined) {
      rawAct = scaled[`${canon.toLowerCase()}_c`];
    } else if (/^PT_\d+$/i.test(canon) && scaled[`${canon.toLowerCase()}_bar`] !== undefined) {
      rawAct = scaled[`${canon.toLowerCase()}_bar`];
    } else if (values[lk] !== undefined) {
      rawAct = values[lk];
    }
    quality = rawAct !== null && rawAct !== undefined ? 'GOOD' : null;
  }

  const isFault = Boolean(
    entry?.fault || faults[`${instCanon}_FLT`] || faults[`${canon}_FLT`]
  );

  return {
    canon,
    override,
    minDisplay,
    maxDisplay,
    rawAct,
    quality,
    isFault,
  };
}

function DynamicSectionCard({
  section,
  live,
  scaling,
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
  return (
    <div className="ov-card" style={{ borderTop: `3px solid ${section.accent}` }}>
      <div className="ov-card-hd">
        <span className="ov-dot" style={{ background: section.accent }} />
        <h3>{section.label}</h3>
      </div>

      <table className="ov-tbl">
        <thead>
          <tr>
            <th>Sensor</th>
            <th className="r" style={{ width: 66 }}>Min</th>
            <th className="r" style={{ width: 66 }}>Max</th>
            <th className="r" style={{ width: 120 }}>Actual Value</th>
          </tr>
        </thead>
        <tbody>
          {section.tags.map((tag, idx) => {
            const {
              canon,
              override,
              minDisplay,
              maxDisplay,
              rawAct,
              quality,
              isFault,
            } = resolveTagReadingValue(tag, live, scaling, sensorScales);

            const isBool = String(tag.dataType || '').toUpperCase() === 'BOOL';
            const dec = Number.isInteger(tag.decimalPlaces) ? tag.decimalPlaces : 2;
            const isCustom =
              override && (override.minScale != null || override.maxScale != null);
            const isEditing = editingTag === canon;

            const isBadQuality = Boolean(live && quality === 'BAD');
            const isNoData =
              !isBadQuality &&
              (rawAct === null ||
                rawAct === undefined ||
                (!isBool && typeof rawAct !== 'string' && !Number.isFinite(Number(rawAct))));

            const actNum = !isNoData && !isBadQuality && !isBool && typeof rawAct !== 'string' ? Number(rawAct) : null;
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
            const isRowErr = isFault || isBadQuality || isBelowMin || isAboveMax;

            const displayValue = isBool
              ? rawAct
                ? 'TRUE'
                : 'FALSE'
              : typeof rawAct === 'string'
                ? rawAct
                : fmtNum(rawAct, dec);

            return (
              <tr
                key={canon}
                className={isRowErr ? 'ov-row-err' : idx % 2 === 1 ? 'ov-row-alt' : ''}
              >
                <td>
                  <div className="ov-name">
                    <span>{tag.name}</span>
                    <span className="ov-tag" title={`PLC: ${tag.activeAddress || tag.address}`}>
                      {canon}
                    </span>
                  </div>
                  {isBadQuality && <div className="ov-err-txt">Bad Quality</div>}
                  {isBelowMin && (
                    <div className="ov-err-txt">
                      Below Min (&lt; {fmtScale(minDisplay)} {tag.unit})
                    </div>
                  )}
                  {isAboveMax && (
                    <div className="ov-err-txt">
                      Above Max (&gt; {fmtScale(maxDisplay)} {tag.unit})
                    </div>
                  )}
                  {isFault && !isBadQuality && !isBelowMin && !isAboveMax && (
                    <div className="ov-err-txt">Channel Fault</div>
                  )}
                </td>

                {/* Min column */}
                <td className="r num" style={{ whiteSpace: 'nowrap' }}>
                  {isBool ? (
                    <span className="ov-unavail">—</span>
                  ) : isEditing ? (
                    <input
                      type="number"
                      step="any"
                      autoFocus={focusField === 'min'}
                      className="ov-num-input"
                      value={draftMin}
                      onChange={(e) => setDraftMin(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') onSaveScale(canon);
                        if (e.key === 'Escape') onCancelEdit();
                      }}
                      aria-label={`${canon} Min`}
                    />
                  ) : (
                    <button
                      type="button"
                      className={`ov-range-btn ${override?.minScale != null ? 'custom' : ''}`}
                      onClick={() => onStartEdit(canon, minDisplay, maxDisplay, 'min')}
                      title="Click to edit Min limit"
                    >
                      {fmtScale(minDisplay)}
                    </button>
                  )}
                </td>

                {/* Max column */}
                <td className="r num" style={{ whiteSpace: 'nowrap' }}>
                  {isBool ? (
                    <span className="ov-unavail">—</span>
                  ) : isEditing ? (
                    <input
                      type="number"
                      step="any"
                      autoFocus={focusField === 'max'}
                      className="ov-num-input"
                      value={draftMax}
                      onChange={(e) => setDraftMax(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') onSaveScale(canon);
                        if (e.key === 'Escape') onCancelEdit();
                      }}
                      aria-label={`${canon} Max`}
                    />
                  ) : (
                    <button
                      type="button"
                      className={`ov-range-btn ${override?.maxScale != null ? 'custom' : ''}`}
                      onClick={() => onStartEdit(canon, minDisplay, maxDisplay, 'max')}
                      title="Click to edit Max limit"
                    >
                      {fmtScale(maxDisplay)}
                    </button>
                  )}
                </td>

                {/* Actual Value column */}
                <td className="r num" style={{ whiteSpace: 'nowrap' }}>
                  {isEditing ? (
                    <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                      <button
                        type="button"
                        className="ov-btn-save"
                        disabled={savingScale}
                        onClick={() => onSaveScale(canon)}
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
                          onClick={() => onResetScale(canon)}
                          title="Reset to default limit"
                        >
                          ↺
                        </button>
                      )}
                    </div>
                  ) : isBadQuality ? (
                    <span className="ov-bad-pill">Bad Quality</span>
                  ) : isNoData ? (
                    <span className="ov-unavail">No Data</span>
                  ) : (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <span className={`ov-val-pill ${isRowErr ? 'err' : ''}`}>
                        <strong>{displayValue}</strong>
                        {tag.unit && <small>{tag.unit}</small>}
                      </span>
                      {isCustom && (
                        <button
                          type="button"
                          className="ov-btn-reset"
                          onClick={() => onResetScale(canon)}
                          title="Reset to default Min/Max"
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
  const { verifiedLive, alarms, loading, sensorScales, setSensorScales, tagCatalog, tagSource } =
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

  // Build sections and 3-column layout dynamically from backend tagCatalog,
  // keeping all enabled display tags visible (showing "No Data" when not polled yet)
  const { dynamicSections, columns, filterTabs } = useMemo(() => {
    const activeDisplayTags = (tagCatalog || []).filter((t) => {
      if (t.enabled === false) return false;
      if (HIDDEN_OVERVIEW_CATEGORIES.has(t.category) && t.isBuiltin) return false;
      if (HIDDEN_OVERVIEW_SECTIONS.has(t.section) && t.isBuiltin) return false;
      return true;
    });

    const grouped = new Map();
    for (const tag of activeDisplayTags) {
      const secKey = tag.section || 'other';
      if (!grouped.has(secKey)) grouped.set(secKey, []);
      grouped.get(secKey).push(tag);
    }

    const orderedKeys = Object.keys(KNOWN_SECTION_META);
    const extraKeys = [...grouped.keys()].filter((k) => !KNOWN_SECTION_META[k]);
    const allKeys = [...orderedKeys.filter((k) => grouped.has(k)), ...extraKeys];

    const sections = allKeys.map((secKey, idx) => {
      const known = KNOWN_SECTION_META[secKey];
      return {
        key: secKey,
        label: known ? known.label : formatSectionTitle(secKey),
        shortLabel: known ? known.shortLabel : formatSectionTitle(secKey).toUpperCase(),
        accent: known ? known.accent : EXTRA_ACCENTS[idx % EXTRA_ACCENTS.length],
        column: known ? known.column : ((idx % 3) + 1),
        diagramKey: known?.diagramKey || null,
        tags: grouped.get(secKey) || [],
      };
    });

    const cols = [[], [], []];
    for (const sec of sections) {
      const targetIdx = Math.max(0, Math.min(2, (sec.column || 1) - 1));
      cols[targetIdx].push(sec);
    }

    const tabs = [...DEFAULT_DIAGRAM_TABS];
    for (const extraKey of extraKeys) {
      tabs.push({
        key: extraKey,
        diagramKey: null,
        label: formatSectionTitle(extraKey).toUpperCase(),
      });
    }

    return { dynamicSections: sections, columns: cols, filterTabs: tabs };
  }, [tagCatalog]);

  const rangeAlerts = useMemo(() => {
    const alerts = [];
    for (const sec of dynamicSections) {
      for (const tag of sec.tags) {
        const {
          canon,
          minDisplay,
          maxDisplay,
          rawAct,
          quality,
          isFault,
        } = resolveTagReadingValue(tag, verifiedLive, scaling, sensorScales);
        if (verifiedLive && quality === 'BAD') {
          alerts.push(`${tag.name} (${canon}): Bad Quality`);
          continue;
        }
        if (rawAct === null || rawAct === undefined || typeof rawAct === 'boolean' || typeof rawAct === 'string') {
          continue;
        }
        const act = Number(rawAct);
        if (!Number.isFinite(act)) continue;
        const dec = Number.isInteger(tag.decimalPlaces) ? tag.decimalPlaces : 2;
        if (minDisplay !== null && minDisplay !== undefined && Number.isFinite(Number(minDisplay)) && act < Number(minDisplay)) {
          alerts.push(`${tag.name} (${canon}): ${act.toFixed(dec)} ${tag.unit} (below Min ${fmtScale(minDisplay)})`);
        } else if (maxDisplay !== null && maxDisplay !== undefined && Number.isFinite(Number(maxDisplay)) && act > Number(maxDisplay)) {
          alerts.push(`${tag.name} (${canon}): ${act.toFixed(dec)} ${tag.unit} (above Max ${fmtScale(maxDisplay)})`);
        } else if (isFault) {
          alerts.push(`${tag.name} (${canon}): Channel Fault`);
        }
      }
    }
    return alerts;
  }, [dynamicSections, verifiedLive, scaling, sensorScales]);

  const pfVal = values.total_power_factor;
  const kwVal = values.kw_active_power ?? values.kw;

  const handleStartEdit = (canonTag, curMin, curMax, field = 'min') => {
    setScaleMsg({ text: '', ok: true });
    setEditingTag(canonTag);
    setFocusField(field);
    setDraftMin(curMin !== null && curMin !== undefined ? String(curMin) : '');
    setDraftMax(curMax !== null && curMax !== undefined ? String(curMax) : '');
  };

  const handleCancelEdit = () => {
    setEditingTag(null);
    setDraftMin('');
    setDraftMax('');
  };

  const handleSaveScale = async (canonTag) => {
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
        tag: canonTag,
        minScale: minVal,
        maxScale: maxVal,
      });
      if (res?.data) setSensorScales(res.data);
      setEditingTag(null);
      setScaleMsg({ text: `Saved ${canonTag} limits.`, ok: true });
    } catch (err) {
      setScaleMsg({ text: err.message || 'Failed to save limits.', ok: false });
    } finally {
      setSavingScale(false);
    }
  };

  const handleResetScale = async (canonTag) => {
    setSavingScale(true);
    try {
      const res = await plcService.resetSensorScale(canonTag);
      if (res?.data) setSensorScales(res.data);
      if (editingTag === canonTag) setEditingTag(null);
      setScaleMsg({ text: `Reset ${canonTag} to default Min/Max.`, ok: true });
    } catch (err) {
      setScaleMsg({ text: err.message || 'Failed to reset limits.', ok: false });
    } finally {
      setSavingScale(false);
    }
  };

  const selectedTabObj =
    sectionFilter === 'all'
      ? null
      : filterTabs.find((t) => t.key === sectionFilter) || null;
  const filteredSingleSection =
    sectionFilter === 'all'
      ? null
      : dynamicSections.find((s) => s.key === sectionFilter) || null;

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
        .ov-mode-chip {
          font-size: 11px;
          font-weight: 700;
          padding: 2px 8px;
          border-radius: 999px;
          background: #eef5fc;
          color: #0d4c82;
          border: 1px solid #bfdbfe;
          text-transform: uppercase;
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
        .ov-mini-tbl th:first-child { text-align: left; }
        .ov-mini-tbl td {
          padding: 3.5px 8px;
          border-bottom: 1px solid #eff4f9;
          vertical-align: middle;
        }
        .ov-mini-tbl tr:last-child td { border-bottom: 0; }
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
        .ov-tbl th.r, .ov-tbl td.r { text-align: right; }
        .ov-tbl td {
          padding: 5px 8px;
          border-bottom: 1px solid #eff4f9;
          vertical-align: middle;
        }
        .ov-tbl tr:last-child td { border-bottom: 0; }
        .ov-row-alt { background: #fafcff; }
        .ov-row-err { background: #fef2f2 !important; }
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
        .ov-bad-pill {
          display: inline-block;
          padding: 2px 8px;
          border-radius: 6px;
          background: #fee2e2;
          color: #991b1b;
          border: 1px solid #fca5a5;
          font-size: 11px;
          font-weight: 700;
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
          <span className="ov-mode-chip" title="Active PLC tag source mode">
            Mode: {tagSource}
          </span>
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
          {filterTabs.map((t) => (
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
              Sensor Alerts ({rangeAlerts.length}): {rangeAlerts.join('  •  ')}
            </div>
          )}
        </div>
      )}

      {/* Top 3 Summary Tables */}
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
          {selectedTabObj?.diagramKey && (
            <div className="ov-card" style={{ padding: 10, borderTop: '3px solid #0d3b6e' }}>
              <ScadaDiagrams2D
                sectionKey={selectedTabObj.diagramKey}
                scaled={scaled}
                values={values}
                scaling={scaling}
                faults={faults}
                sensorScales={sensorScales}
              />
            </div>
          )}
          {filteredSingleSection ? (
            <DynamicSectionCard
              section={filteredSingleSection}
              live={verifiedLive}
              scaling={scaling}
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
          ) : (
            <div className="ov-card" style={{ padding: '10px 14px', color: '#475569' }}>
              No enabled sensors in this section for current mode ({tagSource}). Enable or add tags under <b>Configuration → PLC Tags</b>.
            </div>
          )}
        </div>
      ) : dynamicSections.length === 0 ? (
        <div className="ov-card" style={{ padding: '16px 18px', color: '#475569' }}>
          No active PLC sensors enabled for mode <b>{tagSource}</b>. Configure or enable tags under <b>Configuration → PLC Tags</b>.
        </div>
      ) : (
        <div className="ov-grid">
          {columns.map((col, colIdx) => (
            <div className="ov-col" key={colIdx}>
              {col.map((sec) => (
                <DynamicSectionCard
                  key={sec.key}
                  section={sec}
                  live={verifiedLive}
                  scaling={scaling}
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
