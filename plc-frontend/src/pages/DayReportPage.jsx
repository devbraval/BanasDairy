import React, { useCallback, useEffect, useMemo, useState } from 'react';
import EChartBox from '../components/EChartBox';
import { usePlc } from '../hooks/usePlc';
import { reportService } from '../services/reportService';
import {
  addDay,
  aggDocs,
  clamp,
  convTxt,
  defaultPeriod,
  dsh,
  dstr,
  fnum,
  h12s,
  hhmm,
  hrOpts,
  inr,
  isoD,
  postInfo,
  saveCSV,
  shLab,
  shN,
  t12,
} from '../utils/conversions';

const TIP = {
  trigger: 'axis',
  backgroundColor: '#fff',
  borderColor: '#d3dce8',
  textStyle: { color: '#0f2340', fontSize: 12 },
};
const AX = { axisLabel: { color: '#5b6d88', fontSize: 12, fontWeight: 600 } };
const YX = (name) => ({
  type: 'value',
  name,
  nameTextStyle: { color: '#4d5f7a', fontWeight: 700 },
  axisLabel: { color: '#5b6d88' },
  splitLine: { lineStyle: { color: '#e8edf4' } },
});
const LG = { top: 0, textStyle: { fontWeight: 700, color: '#0f2340' } };

export default function DayReportPage({ active }) {
  const { shifts, cfg, docs, storedTick } = usePlc();

  const [period, setPeriod] = useState(() => defaultPeriod(shifts));
  const [shiftFilter, setShiftFilter] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  /* Date/time picker controlled fields synced with period */
  const [fd, setFd] = useState(() => isoD(period.from));
  const [fh, setFh] = useState(() => String(period.from.getHours() % 12 || 12));
  const [fa, setFa] = useState(() => (period.from.getHours() < 12 ? 'AM' : 'PM'));
  const [td, setTd] = useState(() => isoD(period.to));
  const [th, setTh] = useState(() => String(period.to.getHours() % 12 || 12));
  const [ta, setTa] = useState(() => (period.to.getHours() < 12 ? 'AM' : 'PM'));

  /* Data entry listing & transaction filters */
  const [deType, setDeType] = useState('All');
  const [deShift, setDeShift] = useState('');
  const [deQuery, setDeQuery] = useState('');
  const [txType, setTxType] = useState('All');
  const [txQuery, setTxQuery] = useState('');
  const [txPage, setTxPage] = useState(0);

  const syncInputsFromDates = (f, t) => {
    setFd(isoD(f));
    setFh(String(f.getHours() % 12 || 12));
    setFa(f.getHours() < 12 ? 'AM' : 'PM');
    setTd(isoD(t));
    setTh(String(t.getHours() % 12 || 12));
    setTa(t.getHours() < 12 ? 'AM' : 'PM');
  };

  const applyPeriod = (f, t) => {
    if (t <= f) {
      setErrMsg('"To" must be later than "From".');
      return;
    }
    setErrMsg('');
    setPeriod({ from: f, to: t });
    setTxPage(0);
    syncInputsFromDates(f, t);
  };

  const handleDateControlChange = (nf, nfh, nfa, nt, nth, nta) => {
    if (!nf || !nt) return;
    const [fy, fm, fday] = nf.split('-').map(Number);
    const [ty, tm, tday] = nt.split('-').map(Number);
    const f = new Date(
      fy,
      fm - 1,
      fday,
      (Number(nfh) % 12) + (nfa === 'PM' ? 12 : 0),
      0,
      0,
      0
    );
    const t = new Date(
      ty,
      tm - 1,
      tday,
      (Number(nth) % 12) + (nta === 'PM' ? 12 : 0),
      0,
      0,
      0
    );
    applyPeriod(f, t);
  };

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await reportService.getDayReport({
        from: period.from.toISOString(),
        to: period.to.toISOString(),
        ...(shiftFilter ? { shift: shiftFilter } : {}),
      });
      setReport(res.data);
      setErrMsg('');
    } catch (err) {
      setErrMsg('Failed to load report: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, [period, shiftFilter]);

  useEffect(() => {
    if (active) {
      fetchReport();
    }
  }, [active, fetchReport, storedTick, docs, cfg]);

  /* Derived Production, Consumption & Wastage calculations */
  const computed = useMemo(() => {
    if (!report) return null;
    const fromD = new Date(report.period.from);
    const toD = new Date(report.period.to);
    const hrsSpan = Math.max(1, Math.round((toD - fromD) / 36e5));
    const repDocs = report.manualEntries || [];
    const g = aggDocs(repDocs, shifts);

    const fgProdMt = ((g.A.fries.Production || 0) + (g.O_prodKg || 0)) / 1000;
    const potFedMt = (g.A.potato.Consumption || 0) / 1000;
    const potWasteMt = (g.A.potato.Wastage || 0) / 1000;
    const waterKl = (g.A.water.Consumption || 0) / 1000;
    const watWasteKl = (g.A.water.Wastage || 0) / 1000;
    const kwhUsed = g.A.power.Consumption || 0;
    const kwhWaste = g.A.power.Wastage || 0;
    const oilUsedL = g.O_oil || 0;

    return {
      fromD,
      toD,
      hrsSpan,
      repDocs,
      g,
      fgProdMt,
      potFedMt,
      potWasteMt,
      waterKl,
      watWasteKl,
      kwhUsed,
      kwhWaste,
      oilUsedL,
    };
  }, [report, shifts]);

  const filteredDeDocs = useMemo(() => {
    if (!computed) return [];
    const qText = deQuery.trim().toLowerCase();
    return computed.repDocs
      .filter((d) => {
        if (deType !== 'All' && d.type !== deType) return false;
        const p = postInfo(d.ts0, shifts);
        if (deShift && p.shift !== deShift) return false;
        if (qText) {
          const lineText = (d.lines || [])
            .map((l) => `${l.name} ${l.item} ${l.u}`)
            .join(' ');
          const hay = `${d.no} ${d.type} ${d.ref} ${d.by} ${d.note} ${lineText}`.toLowerCase();
          if (!hay.includes(qText)) return false;
        }
        return true;
      })
      .sort((a, b) => postInfo(b.ts0, shifts).post - postInfo(a.ts0, shifts).post);
  }, [computed, deType, deShift, deQuery, shifts]);

  const pcwTransactions = useMemo(() => {
    return (report?.transactions || []).filter((x) =>
      ['Production', 'Consumption', 'Wastage'].includes(x.type)
    );
  }, [report]);

  const txFiltered = useMemo(() => {
    const q = txQuery.toLowerCase();
    return pcwTransactions.filter(
      (x) =>
        (txType === 'All' || x.type === txType) &&
        (!q ||
          `${x.no} ${x.item} ${x.ref} ${x.by} ${x.type}`
            .toLowerCase()
            .includes(q))
    );
  }, [pcwTransactions, txType, txQuery]);

  const txPages = Math.max(1, Math.ceil(txFiltered.length / 20));
  const safeTxPage = clamp(txPage, 0, txPages - 1);

  /* Charts strictly for Production, Consumption and Wastage */
  const chartOptions = useMemo(() => {
    if (!computed) return {};
    const { repDocs, g } = computed;

    const docOpt = repDocs.length
      ? {
          tooltip: {
            ...TIP,
            valueFormatter: (v) => (v == null ? '—' : v.toFixed(1) + '%'),
          },
          grid: { left: 46, right: 14, top: 34, bottom: 26 },
          xAxis: {
            type: 'category',
            data: ['Potato', 'Water', 'Electricity'],
            ...AX,
          },
          yAxis: YX('Wastage %'),
          series: [
            {
              name: 'Wastage % of use',
              type: 'bar',
              data: ['potato', 'water', 'power'].map((m) =>
                g.A[m].Consumption > 0 && g.A[m].Wastage != null
                  ? +((g.A[m].Wastage / g.A[m].Consumption) * 100).toFixed(1)
                  : null
              ),
              itemStyle: { color: '#dc3c3d', borderRadius: [4, 4, 0, 0] },
              label: {
                show: true,
                position: 'top',
                formatter: (p) => (p.value == null ? '' : p.value + '%'),
              },
            },
          ],
        }
      : null;

    const prodByHour = {};
    repDocs
      .filter((d) => d.type === 'Production')
      .forEach((d) => {
        const h = new Date(d.ts0);
        h.setMinutes(0, 0, 0);
        const k = h.getTime();
        (d.lines || []).forEach((l) => {
          if ((l.measure === 'fries' || (l.item !== 'fries' && l.bu === 'kg')) && l.b != null) {
            prodByHour[k] = (prodByHour[k] || 0) + l.b / 1000;
          }
        });
      });
    const phKeys = Object.keys(prodByHour)
      .map(Number)
      .sort((a, b) => a - b);
    const prodOpt = phKeys.length
      ? {
          tooltip: TIP,
          grid: { left: 54, right: 14, top: 34, bottom: 26 },
          xAxis: {
            type: 'category',
            data: phKeys.map(
              (t) => dsh(new Date(t)) + ' ' + h12s(new Date(t).getHours())
            ),
            ...AX,
          },
          yAxis: YX('MT'),
          series: [
            {
              name: 'Production (MT)',
              type: 'bar',
              data: phKeys.map((k) => +prodByHour[k].toFixed(2)),
              itemStyle: { color: '#0aac23', borderRadius: [4, 4, 0, 0] },
            },
          ],
        }
      : null;

    const consByHour = {};
    repDocs
      .filter((d) => d.type === 'Consumption')
      .forEach((d) => {
        const h = new Date(d.ts0);
        h.setMinutes(0, 0, 0);
        const k = h.getTime();
        consByHour[k] = consByHour[k] || { kwh: 0, wat: 0 };
        (d.lines || []).forEach((l) => {
          if (l.measure === 'power' && l.b != null) consByHour[k].kwh += l.b;
          if (l.measure === 'water' && l.b != null) {
            consByHour[k].wat += l.b / 1000;
          }
        });
      });
    const chKeys = Object.keys(consByHour)
      .map(Number)
      .sort((a, b) => a - b);
    const consOpt = chKeys.length
      ? {
          tooltip: TIP,
          legend: LG,
          grid: { left: 60, right: 56, top: 44, bottom: 26 },
          xAxis: {
            type: 'category',
            data: chKeys.map(
              (t) => dsh(new Date(t)) + ' ' + h12s(new Date(t).getHours())
            ),
            ...AX,
          },
          yAxis: [YX('kWh'), { ...YX('Water KL'), splitLine: { show: false } }],
          series: [
            {
              name: 'Electricity (kWh)',
              type: 'bar',
              data: chKeys.map((k) => Math.round(consByHour[k].kwh)),
              itemStyle: { color: '#f2a600', borderRadius: [4, 4, 0, 0] },
            },
            {
              name: 'Water (KL)',
              type: 'line',
              yAxisIndex: 1,
              data: chKeys.map((k) => +consByHour[k].wat.toFixed(2)),
              itemStyle: { color: '#20a37a' },
            },
          ],
        }
      : null;

    return { docOpt, prodOpt, consOpt };
  }, [computed]);

  return (
    <section className="screen on" id="sc-rep">
      <div className="sh">
        <div>
          <h1>Production, Consumption &amp; Wastage Report</h1>
          <p>
            Day and shift summary of entered Production, Consumption and Wastage records
          </p>
        </div>
        <div className="meta">
          <span>
            {computed
              ? `${dstr(computed.fromD)}, ${t12(hhmm(computed.fromD))} to ${dstr(computed.toD)}, ${t12(hhmm(computed.toD))} (${computed.hrsSpan} h)`
              : 'Loading…'}
          </span>
          <b>
            {computed
              ? `${computed.repDocs.length} data entr${computed.repDocs.length === 1 ? 'y' : 'ies'}`
              : '—'}
          </b>
        </div>
      </div>

      <div className="rbar" aria-label="Report filters">
        <div className="fgrp">
          <b>From</b>
          <input
            type="date"
            className="dpick"
            value={fd}
            onChange={(e) => {
              setFd(e.target.value);
              handleDateControlChange(e.target.value, fh, fa, td, th, ta);
            }}
          />
          <select
            value={fh}
            onChange={(e) => {
              setFh(e.target.value);
              handleDateControlChange(fd, e.target.value, fa, td, th, ta);
            }}
          >
            {hrOpts().map(([v, t]) => (
              <option key={v} value={v}>
                {t}:00
              </option>
            ))}
          </select>
          <select
            value={fa}
            onChange={(e) => {
              setFa(e.target.value);
              handleDateControlChange(fd, fh, e.target.value, td, th, ta);
            }}
          >
            <option>AM</option>
            <option>PM</option>
          </select>
        </div>

        <div className="fgrp">
          <b>To</b>
          <input
            type="date"
            className="dpick"
            value={td}
            onChange={(e) => {
              setTd(e.target.value);
              handleDateControlChange(fd, fh, fa, e.target.value, th, ta);
            }}
          />
          <select
            value={th}
            onChange={(e) => {
              setTh(e.target.value);
              handleDateControlChange(fd, fh, fa, td, e.target.value, ta);
            }}
          >
            {hrOpts().map(([v, t]) => (
              <option key={v} value={v}>
                {t}:00
              </option>
            ))}
          </select>
          <select
            value={ta}
            onChange={(e) => {
              setTa(e.target.value);
              handleDateControlChange(fd, fh, fa, td, th, e.target.value);
            }}
          >
            <option>AM</option>
            <option>PM</option>
          </select>
        </div>

        <div className="fgrp">
          <b>Shift</b>
          <select
            value={shiftFilter}
            onChange={(e) => {
              setShiftFilter(e.target.value);
              setTxPage(0);
            }}
          >
            <option value="">All shifts</option>
            {shifts.map((s) => (
              <option key={s.id} value={s.id}>
                Shift {shN(s.id, shifts)} · {shLab(s.id, shifts)}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          className="btn sm"
          onClick={() => {
            const d = defaultPeriod(shifts);
            applyPeriod(d.from, d.to);
          }}
        >
          ● Today (live)
        </button>
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            const d = defaultPeriod(shifts);
            applyPeriod(addDay(d.from, -1), d.from);
          }}
        >
          Yesterday
        </button>
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            const d = defaultPeriod(shifts);
            applyPeriod(addDay(d.from, -7), d.to);
          }}
        >
          Last 7 days
        </button>

        <button
          type="button"
          className="btn sm"
          onClick={() =>
            saveCSV(
              `day-report-${isoD(period.from)}_to_${isoD(period.to)}.csv`,
              [
                [
                  'Entry no',
                  'Date',
                  'Time',
                  'Shift',
                  'Type',
                  'Item',
                  'Quantity',
                  'Unit',
                  'Reference',
                  'By',
                ],
                ...txFiltered.map((x) => {
                  const dt = new Date(x.ts);
                  return [
                    x.no,
                    isoD(dt),
                    t12(hhmm(dt)),
                    shN(x.shift, shifts),
                    x.type,
                    x.item,
                    x.qty == null ? '' : x.qty,
                    x.unit,
                    x.ref,
                    x.by,
                  ];
                }),
              ]
            )
          }
        >
          ⬇ Report CSV
        </button>
        <button
          type="button"
          className="btn sm"
          onClick={() => window.print()}
        >
          🖨 Print / PDF
        </button>
        <span className="dlab">{errMsg || (loading ? 'Loading report…' : '')}</span>
      </div>

      {computed && (
        <>
          <div className="tiles">
            <div className="tile" style={{ '--tc': '#0aac23' }}>
              <span>Production (Fries)</span>
              <b className="num">
                {computed.fgProdMt > 0 ? computed.fgProdMt.toFixed(2) : '0.00'}
                <small> MT</small>
              </b>
              <em>
                {computed.potFedMt > 0 && computed.fgProdMt > 0
                  ? `Yield ${((computed.fgProdMt / computed.potFedMt) * 100).toFixed(1)}%`
                  : 'Finished production entered'}
              </em>
            </div>
            <div className="tile" style={{ '--tc': '#2f80ed' }}>
              <span>Consumption (Potato)</span>
              <b className="num">
                {computed.potFedMt > 0 ? computed.potFedMt.toFixed(2) : '0.00'}
                <small> MT</small>
              </b>
              <em>Raw potato fed</em>
            </div>
            <div className="tile" style={{ '--tc': '#20a37a' }}>
              <span>Consumption (Water)</span>
              <b className="num">
                {computed.waterKl > 0 ? computed.waterKl.toFixed(2) : '0.00'}
                <small> KL</small>
              </b>
              <em>Water used</em>
            </div>
            <div className="tile" style={{ '--tc': '#f2a600' }}>
              <span>Consumption (Electricity)</span>
              <b className="num">
                {inr(computed.kwhUsed)}
                <small> kWh</small>
              </b>
              <em>Power consumed</em>
            </div>
            <div className="tile" style={{ '--tc': '#e0533d' }}>
              <span>Consumption (Oil)</span>
              <b className="num">
                {inr(computed.oilUsedL)}
                <small> L</small>
              </b>
              <em>Cooking oil consumed</em>
            </div>
            <div className="tile" style={{ '--tc': '#dc3c3d' }}>
              <span>Wastage (Potato / Water)</span>
              <b className="num">
                {computed.potWasteMt.toFixed(2)}
                <small> MT</small>
              </b>
              <em>
                Water waste: {computed.watWasteKl.toFixed(2)} KL
                {computed.kwhWaste > 0 ? ` · ${inr(computed.kwhWaste)} kWh` : ''}
              </em>
            </div>
          </div>

          <div className="g12">
            <div className="card c12">
              <h3>Data entry listing ({filteredDeDocs.length})</h3>
              <div className="sub">
                Production, Consumption and Wastage entries for the selected date range and filters
              </div>
              <div className="rbar" style={{ margin: '8px 0' }}>
                <label>
                  Type{' '}
                  <select
                    value={deType}
                    onChange={(e) => setDeType(e.target.value)}
                  >
                    <option value="All">All</option>
                    <option value="Production">Production</option>
                    <option value="Consumption">Consumption</option>
                    <option value="Wastage">Wastage</option>
                  </select>
                </label>
                <label>
                  Shift{' '}
                  <select
                    value={deShift}
                    onChange={(e) => setDeShift(e.target.value)}
                  >
                    <option value="">All shifts</option>
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        Shift {shN(s.id, shifts)}
                      </option>
                    ))}
                  </select>
                </label>
                <input
                  type="search"
                  placeholder="Search item, entry no, ref, person…"
                  aria-label="Filter data entry listing"
                  value={deQuery}
                  onChange={(e) => setDeQuery(e.target.value)}
                />
                {(deType !== 'All' || deShift || deQuery) && (
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => {
                      setDeType('All');
                      setDeShift('');
                      setDeQuery('');
                    }}
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="tw scroll" style={{ maxHeight: 340 }}>
                <table className="t">
                  <thead>
                    <tr>
                      <th>Day and shift</th>
                      <th>Type</th>
                      <th>Item</th>
                      <th className="r">Quantity</th>
                      <th className="r">Base</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDeDocs.length ? (
                      filteredDeDocs.flatMap((d) => {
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
                            <td className="r num">
                              {l.b == null ? '—' : `${fnum(l.b)} ${l.bu}`}
                            </td>
                          </tr>
                        ));
                      })
                    ) : (
                      <tr>
                        <td colSpan="5">
                          No matching Data Entry records for this period and filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card c12">
              <h3>Entered production, consumption and wastage</h3>
              <div className="sub">
                Totals and wastage percentage across Production, Consumption and Wastage entries
              </div>
              <div className="g12" style={{ marginTop: 8 }}>
                <div style={{ gridColumn: 'span 7', minWidth: 0 }}>
                  <div className="tw">
                    <table className="t">
                      <thead>
                        <tr>
                          <th>Measure</th>
                          <th className="r">Production</th>
                          <th className="r">Consumption</th>
                          <th className="r">Wastage</th>
                          <th className="r">Wastage % of use</th>
                        </tr>
                      </thead>
                      <tbody>
                        {computed.repDocs.length ? (
                          [
                            ['Potato', 'potato', 'MT', 1000],
                            ['Water', 'water', 'KL', 1000],
                            ['Electricity', 'power', 'kWh', 1],
                            ['Finished fries', 'fries', 'MT', 1000],
                          ].map(([n, m, u, div]) => {
                            const gVal = (t) => {
                              const base = computed.g.A[m][t];
                              const extra =
                                m === 'fries' && t === 'Production'
                                  ? computed.g.O_prodKg || 0
                                  : 0;
                              if (base == null && !extra) return null;
                              return ((base || 0) + extra) / div;
                            };
                            const pr = gVal('Production');
                            const co = gVal('Consumption');
                            const wa = gVal('Wastage');
                            const base = m === 'fries' ? pr : co;
                            const wp =
                              base > 0 && wa != null ? (wa / base) * 100 : null;
                            const d = m === 'power' ? 0 : 2;
                            return (
                              <tr key={m}>
                                <td>
                                  <b>{n}</b> <small>{u}</small>
                                </td>
                                <td className="r num">
                                  {pr == null ? '—' : <b>{inr(pr, d)}</b>}
                                </td>
                                <td className="r num">
                                  {co == null ? '—' : <b>{inr(co, d)}</b>}
                                </td>
                                <td className="r num">
                                  {wa == null ? '—' : <b>{inr(wa, d)}</b>}
                                </td>
                                <td className="r num">
                                  {wp == null ? '—' : inr(wp, 1) + '%'}
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan="5">
                              No Production, Consumption or Wastage entries for this period.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                <div style={{ gridColumn: 'span 5', minWidth: 0 }}>
                  <EChartBox
                    option={chartOptions.docOpt}
                    style={{ height: 230 }}
                    emptyMessage={
                      chartOptions.docOpt
                        ? null
                        : 'Data unavailable — add records in Data Entry.'
                    }
                  />
                </div>
              </div>

              <h4 style={{ margin: '14px 0 4px', fontSize: 13.5 }}>
                Shift-wise (Production, Consumption &amp; Wastage)
              </h4>
              <div className="tw">
                <table className="t">
                  <thead>
                    <tr>
                      <th>Shift</th>
                      <th className="r">Fries made MT</th>
                      <th className="r">Potato used MT</th>
                      <th className="r">Potato waste MT</th>
                      <th className="r">Water used KL</th>
                      <th className="r">Water waste KL</th>
                      <th className="r">Electricity used kWh</th>
                      <th className="r">Electricity waste kWh</th>
                    </tr>
                  </thead>
                  <tbody>
                    {computed.repDocs.length ? (
                      shifts.map((s) => {
                        const sG = computed.g.S[s.id] || {};
                        const v = (m, t, div) => {
                          const base = sG[`${m}|${t}`];
                          const extra =
                            m === 'fries' && t === 'Production'
                              ? sG['O_prodKg|Production'] || 0
                              : 0;
                          if (base == null && !extra) return '—';
                          return inr(((base || 0) + extra) / div, m === 'power' ? 0 : 2);
                        };
                        return (
                          <tr key={s.id}>
                            <td>
                              <b>{shN(s.id, shifts)}</b>{' '}
                              <small>{shLab(s.id, shifts)}</small>
                            </td>
                            <td className="r num">{v('fries', 'Production', 1000)}</td>
                            <td className="r num">{v('potato', 'Consumption', 1000)}</td>
                            <td className="r num">{v('potato', 'Wastage', 1000)}</td>
                            <td className="r num">{v('water', 'Consumption', 1000)}</td>
                            <td className="r num">{v('water', 'Wastage', 1000)}</td>
                            <td className="r num">{v('power', 'Consumption', 1)}</td>
                            <td className="r num">{v('power', 'Wastage', 1)}</td>
                          </tr>
                        );
                      })
                    ) : (
                      <tr>
                        <td colSpan="8">—</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {Object.values(computed.g.O).length > 0 && (
                <div className="note" style={{ fontSize: 12.5 }}>
                  <b>Other items entered:</b>{' '}
                  {Object.values(computed.g.O)
                    .map(
                      (o) =>
                        `${o.name} (${o.type.toLowerCase()}) ${fnum(o.sum)} ${o.u}`
                    )
                    .join(' · ')}
                </div>
              )}
            </div>

            <div className="card c6">
              <h3>Production by hour</h3>
              <div className="sub">Finished production entered per hour (MT)</div>
              <EChartBox
                option={chartOptions.prodOpt}
                emptyMessage={
                  chartOptions.prodOpt
                    ? null
                    : 'No Production entries recorded in this period.'
                }
              />
            </div>

            <div className="card c6">
              <h3>Consumption by hour</h3>
              <div className="sub">Electricity (kWh) and Water (KL) entered per hour</div>
              <EChartBox
                option={chartOptions.consOpt}
                emptyMessage={
                  chartOptions.consOpt
                    ? null
                    : 'No Consumption entries recorded in this period.'
                }
              />
            </div>

            <div className="card c12">
              <h3>Production, Consumption &amp; Wastage transactions</h3>
              <div className="sub">
                Detailed line items from Data Entry for the selected period
              </div>
              <div className="rbar">
                <select
                  value={txType}
                  onChange={(e) => {
                    setTxType(e.target.value);
                    setTxPage(0);
                  }}
                >
                  {['All', 'Production', 'Consumption', 'Wastage'].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <input
                  placeholder="Search number, item, ref, person…"
                  value={txQuery}
                  onChange={(e) => {
                    setTxQuery(e.target.value);
                    setTxPage(0);
                  }}
                />
              </div>
              <div className="tw">
                <table className="t">
                  <thead>
                    <tr>
                      <th>Entry no</th>
                      <th>Date · time · shift</th>
                      <th>Type</th>
                      <th>Item</th>
                      <th className="r">Quantity</th>
                      <th>Reference</th>
                      <th>By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {txFiltered.length ? (
                      txFiltered
                        .slice(safeTxPage * 20, safeTxPage * 20 + 20)
                        .map((x, idx) => (
                          <tr key={`${x.no}-${idx}`}>
                            <td className="num">{x.no}</td>
                            <td className="num">
                              {dsh(new Date(x.ts))} ·{' '}
                              <b>{t12(hhmm(new Date(x.ts)))}</b> ·{' '}
                              {shN(x.shift, shifts)}
                            </td>
                            <td>
                              <span
                                className={`chipx ${
                                  x.type === 'Wastage'
                                    ? 'k-c'
                                    : x.type === 'Production'
                                      ? 'k-ok'
                                      : 'k-i'
                                }`}
                              >
                                {x.type}
                              </span>
                            </td>
                            <td>{x.item}</td>
                            <td className="r num">
                              {x.qty == null ? '—' : `${fnum(x.qty)} ${x.unit}`}
                            </td>
                            <td className="num">{x.ref}</td>
                            <td>{x.by}</td>
                          </tr>
                        ))
                    ) : (
                      <tr>
                        <td colSpan="7">
                          No Production, Consumption or Wastage transactions for this period.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="rbar">
                <button
                  type="button"
                  className="btn sm"
                  disabled={safeTxPage <= 0}
                  onClick={() => setTxPage((p) => Math.max(0, p - 1))}
                >
                  ‹ Previous
                </button>
                <button
                  type="button"
                  className="btn sm"
                  disabled={safeTxPage >= txPages - 1}
                  onClick={() => setTxPage((p) => Math.min(txPages - 1, p + 1))}
                >
                  Next ›
                </button>
                <span className="note">
                  {txFiltered.length} item{txFiltered.length === 1 ? '' : 's'} · page{' '}
                  {safeTxPage + 1} of {txPages}
                </span>
              </div>
            </div>
          </div>

          {Array.isArray(report.dynamicSensorSummary) && report.dynamicSensorSummary.length > 0 && (
            <div className="g12">
              <div className="card c12">
                <div className="sh" style={{ marginBottom: 8 }}>
                  <div>
                    <h3>Dynamic PLC Sensor History Summary ({report.dynamicSensorSummary.length} tags)</h3>
                    <div className="sub">
                      Aggregated directly from PostgreSQL <code>plc_tag_readings</code> for the selected period (including newly added admin tags)
                    </div>
                  </div>
                </div>
                <div className="tw scroll" style={{ maxHeight: 320 }}>
                  <table className="t">
                    <thead>
                      <tr>
                        <th>Tag Key</th>
                        <th>Sensor Name</th>
                        <th>Section</th>
                        <th>Address</th>
                        <th className="r">Samples (Good / Bad)</th>
                        <th className="r">Min</th>
                        <th className="r">Avg</th>
                        <th className="r">Max</th>
                        <th className="r">Latest</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.dynamicSensorSummary.map((row) => (
                        <tr key={row.tag_key}>
                          <td><b>{row.tag_key}</b></td>
                          <td>{row.name}</td>
                          <td>{row.section}</td>
                          <td className="num">{row.address || '—'}</td>
                          <td className="r num">
                            {row.sample_count} ({row.good_count} / {row.bad_count})
                          </td>
                          <td className="r num">
                            {row.min_val != null ? `${Number(row.min_val).toFixed(2)} ${row.unit}` : '—'}
                          </td>
                          <td className="r num">
                            {row.avg_val != null ? `${Number(row.avg_val).toFixed(2)} ${row.unit}` : '—'}
                          </td>
                          <td className="r num">
                            {row.max_val != null ? `${Number(row.max_val).toFixed(2)} ${row.unit}` : '—'}
                          </td>
                          <td className="r num">
                            {row.latest_quality !== 'GOOD'
                              ? 'Bad Quality'
                              : row.latest_bool !== null && row.latest_bool !== undefined
                                ? row.latest_bool
                                  ? 'TRUE'
                                  : 'FALSE'
                                : row.latest_num != null
                                  ? `${Number(row.latest_num).toFixed(2)} ${row.unit}`
                                  : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      <div className="sfoot">
        Production, Consumption &amp; Wastage Day Report
      </div>
    </section>
  );
}
