import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_RATES,
  INITIAL_LOOPS,
  PLC_TAG_MAP,
  UTILITY_MACHINES,
} from '../config/plcTags';
import { usePlc } from '../hooks/usePlc';
import { createPlantScene } from '../three/createPlantScene';
import { TOUR_ORDER } from '../three/machineDefs';
import {
  aggDocs,
  dayStart,
  fmtTime,
  fmtv,
  inr,
  postInfo,
} from '../utils/conversions';

export default function Plant3DPage({ active }) {
  const {
    plcConnected,
    live,
    verifiedLive,
    events,
    alarms,
    isLineActive,
    shifts,
    cfg,
    docs,
    quickEntries,
    loading,
  } = usePlc();

  const stageRef = useRef(null);
  const labelsRef = useRef(null);
  const sceneCtrlRef = useRef(null);

  const [machinesMeta, setMachinesMeta] = useState({});
  const [selectedMachine, setSelectedMachine] = useState(null);
  const [ctlTab, setCtlTab] = useState('c');
  const [machineSubTab, setMachineSubTab] = useState('live');
  const [activeCam, setActiveCam] = useState('overview');
  const [tourActive, setTourActive] = useState(false);
  const [hidePanels, setHidePanels] = useState(false);
  const [hideLabels, setHideLabels] = useState(false);

  const handleSelectMachine = (id) => {
    setSelectedMachine(id);
    setCtlTab('m');
  };

  useEffect(() => {
    if (!stageRef.current || !labelsRef.current) return undefined;
    const ctrl = createPlantScene(stageRef.current, labelsRef.current, {
      onSelectMachine: handleSelectMachine,
    });
    sceneCtrlRef.current = ctrl;
    setMachinesMeta(ctrl.machines);
    return () => {
      ctrl.destroy();
      sceneCtrlRef.current = null;
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle('nopanels', hidePanels);
    return () => document.body.classList.remove('nopanels');
  }, [hidePanels]);

  useEffect(() => {
    document.body.classList.toggle('nolabels', hideLabels);
    return () => document.body.classList.remove('nolabels');
  }, [hideLabels]);

  useEffect(() => {
    if (active && sceneCtrlRef.current) {
      const t = setTimeout(() => sceneCtrlRef.current?.resize(), 50);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [active]);

  useEffect(() => {
    if (!tourActive) return undefined;
    let idx = 0;
    const step = () => {
      const cam = TOUR_ORDER[idx % TOUR_ORDER.length];
      idx += 1;
      setActiveCam(cam);
      sceneCtrlRef.current?.flyToCam(cam, 2.2);
    };
    step();
    const timer = setInterval(step, 6000);
    return () => clearInterval(timer);
  }, [tourActive]);

  const machineStatuses = useMemo(() => {
    const out = {};
    const ids = Object.keys(machinesMeta).length
      ? Object.keys(machinesMeta)
      : [
          'hopper',
          'washer',
          'peeler',
          'scrubber',
          'cutter',
          'blancher',
          'dryer',
          'fryer',
          'shaker',
          'iqf',
          'packing',
          'coldstore',
          ...UTILITY_MACHINES,
        ];
    ids.forEach((id) => {
      if (!(plcConnected || live?.simulated) || !live || live.isStale) {
        out[id] = 'alarm';
      } else if (alarms.some((a) => a.eq === id && a.s === 'w')) {
        out[id] = 'alarm';
      } else {
        out[id] = live.MotorStatus === true ? 'run' : 'stop';
      }
    });
    return out;
  }, [machinesMeta, plcConnected, live, alarms]);

  useEffect(() => {
    sceneCtrlRef.current?.updateState({
      verifiedLive,
      isLineActive,
      machineStatuses,
      selectedMachine,
      renderPaused: !active,
    });
  }, [verifiedLive, isLineActive, machineStatuses, selectedMachine, active]);

  const todayKpis = useMemo(() => {
    const ds = dayStart(shifts);
    const t0 = new Date();
    if (t0.getHours() < ds) t0.setDate(t0.getDate() - 1);
    t0.setHours(ds, 0, 0, 0);
    const t0Ms = t0.getTime();
    const t1Ms = t0Ms + 864e5;

    const todayDocs = docs.filter((d) => {
      const p = postInfo(d.ts0, shifts).post;
      return p >= t0Ms && p < t1Ms;
    });
    const todayQuick = quickEntries.filter((e) => {
      const p = postInfo(e.ts, shifts).post;
      return p >= t0Ms && p < t1Ms;
    });

    const g = aggDocs(todayDocs, shifts);
    const fgKg =
      (g.A.fries.Production || 0) +
      (g.O_prodKg || 0) +
      todayQuick
        .filter((e) => e.key === 'fg_pack')
        .reduce((a, e) => a + e.val * 1000, 0);
    const potKg =
      (g.A.potato.Consumption || 0) +
      todayQuick
        .filter((e) => e.key === 'pot_fed')
        .reduce((a, e) => a + e.val * 1000, 0);
    const kwh = g.A.power.Consumption || 0;
    const watL = g.A.water.Consumption || 0;
    const oilL =
      (g.O_oil || 0) +
      todayQuick
        .filter((e) => e.key === 'oil_used')
        .reduce((a, e) => a + e.val, 0);
    const steamMt = todayQuick
      .filter((e) => e.key === 'f_stm')
      .reduce((a, e) => a + e.val, 0);

    const simProd = verifiedLive?.production;
    const simTotals = verifiedLive?.totals;
    const simCost = verifiedLive?.cost;

    const fgMt =
      fgKg > 0 ? fgKg / 1000 : Number(simProd?.frozenFriesMt ?? simTotals?.friesMadeMt ?? 0);
    const potMt = potKg > 0 ? potKg / 1000 : Number(simProd?.rawPotatoMt ?? 0);
    const yieldPct =
      fgMt > 0 && potMt > 0 ? (fgMt / potMt) * 100 : Number(simProd?.yieldPct ?? 0);

    const effKwh = kwh > 0 ? kwh : Number(simTotals?.electricityKwh ?? 0);
    const effWatKl = watL > 0 ? watL / 1000 : Number(simTotals?.waterKl ?? 0);
    const effOilL = oilL > 0 ? oilL : Number(simTotals?.palmOilL ?? 0);
    const effSteamMt = steamMt > 0 ? steamMt : Number(simTotals?.steamMt ?? 0);

    const rKwh = cfg.rates?.kwh ?? DEFAULT_RATES.kwh;
    const rWat = cfg.rates?.water ?? DEFAULT_RATES.water;
    const rOil = cfg.rates?.oil ?? DEFAULT_RATES.oil;
    const cKwh = effKwh > 0 ? effKwh * rKwh : Number(simCost?.electricityCost ?? 0);
    const cWat = effWatKl > 0 ? effWatKl * rWat : Number(simCost?.waterCost ?? 0);
    const cOil = effOilL > 0 ? effOilL * 0.91 * rOil : Number(simCost?.palmOilCost ?? 0);
    const tc = cKwh + cWat + cOil > 0 ? cKwh + cWat + cOil : Number(simCost?.totalCost ?? 0);

    return {
      fgKg: fgMt * 1000,
      fgMt,
      potKg: potMt * 1000,
      potMt,
      yieldPct,
      kwh: effKwh,
      watL: effWatKl * 1000,
      watKl: effWatKl,
      oilL: effOilL,
      steamMt: effSteamMt,
      cKwh,
      cWat,
      cOil,
      tc,
    };
  }, [shifts, docs, quickEntries, cfg.rates, verifiedLive]);

  const isSimulated = Boolean(live?.simulated && !live?.isStale);
  let stateClass = 'state st-alarm';
  let stateText = 'PLC disconnected';
  if (!plcConnected && !isSimulated) {
    stateClass = 'state st-alarm';
    stateText = 'PLC disconnected';
  } else if (!live || live.isStale) {
    stateClass = 'state st-alarm';
    stateText = 'PLC data stale';
  } else if (live.MotorStatus === true) {
    stateClass = 'state st-running';
    stateText = isSimulated ? 'Line running (Test Gen)' : 'Motor running (PLC)';
  } else {
    stateClass = 'state st-stopped';
    stateText = isSimulated ? 'Line stopped (Test Gen)' : 'Motor stopped (PLC)';
  }

  const tempVal =
    verifiedLive?.Temperature != null
      ? `${verifiedLive.Temperature.toFixed(1)} °C`
      : 'Data unavailable';
  const presVal =
    verifiedLive?.Pressure != null
      ? `${verifiedLive.Pressure.toFixed(2)} bar`
      : 'Data unavailable';

  const critAlarm = alarms.find((a) => a.s === 'c') || alarms.find((a) => a.s === 'w');

  const selMeta = selectedMachine ? machinesMeta[selectedMachine] : null;
  const selStatus = selectedMachine ? machineStatuses[selectedMachine] || 'alarm' : null;
  const selChip = {
    run: { cls: 'chip c-ok', text: '● Running' },
    stop: { cls: 'chip c-n', text: '○ Stopped' },
    alarm: { cls: 'chip c-w', text: '▲ Attention / Disconnected' },
    estop: { cls: 'chip c-c', text: '■ Fault' },
  }[selStatus || 'alarm'];

  const sensors = verifiedLive?.sensors || null;
  const csvScaled = sensors?.scaled || {};
  const csvVals = sensors?.values || {};
  const activeFaults = sensors?.faults
    ? Object.entries(sensors.faults).filter(([, isFault]) => Boolean(isFault))
    : [];

  const renderMachineTags = () => {
    if (!selectedMachine) return null;
    const fmtSensor = (v, unit, dec = 2) =>
      v != null && Number.isFinite(Number(v)) ? `${Number(v).toFixed(dec)} ${unit}`.trim() : 'Data unavailable';

    if (machineSubTab === 'live') {
      let rows = [
        ['Machine sensors', sensors ? 'See Monitors tab (live PLC sensors)' : 'Data unavailable'],
      ];
      if (selectedMachine === 'blancher') {
        rows = [
          ['Steam Header Temp · TT_05 (%IW104)', fmtSensor(csvScaled.tt_05_c ?? verifiedLive?.Temperature, '°C', 2)],
          ['Blancher Steam Pressure · PT_09 (%IW128)', fmtSensor(csvScaled.pt_09_bar, 'bar', 2)],
          ['Hot/Soft Water Flow · FT4_SAI (%MD8000)', fmtSensor(csvVals.ft4_sai, 'm³/h', 2)],
        ];
      } else if (selectedMachine === 'peeler') {
        rows = [
          ['Steam Header Pressure · PT_05 (%IW184)', fmtSensor(csvScaled.pt_05_bar ?? verifiedLive?.Pressure, 'bar', 2)],
          ['HP Steam Flow · FT1_SAI (%MD8008)', fmtSensor(csvVals.ft1_sai, 'kg/h', 1)],
        ];
      } else if (selectedMachine === 'dryer') {
        rows = [
          ['Dryer Steam Pressure · PT_07 (%IW188)', fmtSensor(csvScaled.pt_07_bar, 'bar', 2)],
          ['PHE Outlet Temp · TT_06 (%IW106)', fmtSensor(csvScaled.tt_06_c, '°C', 2)],
        ];
      } else if (selectedMachine === 'fryer') {
        rows = [
          ['Oil Tank Temp FF · TT_07 (%IW108)', fmtSensor(csvScaled.tt_07_c, '°C', 2)],
          ['Oil Tank Temp SP · TT_08 (%IW110)', fmtSensor(csvScaled.tt_08_c, '°C', 2)],
          ['Fryer Steam Pressure · PT_10 (%IW130)', fmtSensor(csvScaled.pt_10_bar, 'bar', 2)],
          ['Veg Oil Flow FF · FT8_SAI (%MD8024)', fmtSensor(csvVals.ft8_sai, 'm³/h', 4)],
          ['Veg Oil Flow SP · FT9_SAI (%MD8028)', fmtSensor(csvVals.ft9_sai, 'm³/h', 4)],
        ];
      } else if (selectedMachine === 'chiller') {
        rows = [
          ['Chilled Water Temp · TT_03 (%IW100)', fmtSensor(csvScaled.tt_03_c, '°C', 2)],
          ['Retrograder CHW Temp · TT_04 (%IW102)', fmtSensor(csvScaled.tt_04_c, '°C', 2)],
          ['Chilled Water Pressure · PT_03 (%IW180)', fmtSensor(csvScaled.pt_03_bar, 'bar', 2)],
          ['Chilled Water Flow · FT7_SAI (%MD8020)', fmtSensor(csvVals.ft7_sai, 'm³/h', 2)],
        ];
      } else if (selectedMachine === 'iqf') {
        rows = [
          ['Chilled Water Header · TT_03 (%IW100)', fmtSensor(csvScaled.tt_03_c, '°C', 2)],
          ['Chilled Water Flow · FT7_SAI (%MD8020)', fmtSensor(csvVals.ft7_sai, 'm³/h', 2)],
        ];
      } else if (selectedMachine === 'watertank' || selectedMachine === 'hwsys') {
        rows = [
          ['Raw Water Flow · FT3_SAI (%MD8016)', fmtSensor(csvVals.ft3_sai, 'm³/h', 2)],
          ['Soft Water Flow · FT4_SAI (%MD8000)', fmtSensor(csvVals.ft4_sai, 'm³/h', 2)],
          ['RO Water Flow · FT5_SAI (%MD8004)', fmtSensor(csvVals.ft5_sai, 'm³/h', 2)],
          ['Filtrate Temp · TT_01 (%IW96)', fmtSensor(csvScaled.tt_01_c, '°C', 2)],
          ['Soft Water Temp · TT_02 (%IW98)', fmtSensor(csvScaled.tt_02_c, '°C', 2)],
          ['Filtrate / Soft Pressure · PT_01 / PT_02', `${fmtSensor(csvScaled.pt_01_bar, 'bar', 2)} / ${fmtSensor(csvScaled.pt_02_bar, 'bar', 2)}`],
        ];
      } else if (selectedMachine === 'boiler') {
        rows = [
          ['HP Steam Flow · FT1_SAI (%MD8008)', fmtSensor(csvVals.ft1_sai, 'kg/h', 1)],
          ['Condensate Flow · FT2_SAI (%MD8012)', fmtSensor(csvVals.ft2_sai, 'kg/h', 1)],
          ['Steam Total · FT_01_TOTAL (%MD1500)', fmtSensor(csvVals.ft_01_total, 'kg', 0)],
          ['Steam Header · PT_05 (%IW184)', fmtSensor(csvScaled.pt_05_bar, 'bar', 2)],
          ['Accumulator · PT_06 (%IW186)', fmtSensor(csvScaled.pt_06_bar, 'bar', 2)],
        ];
      } else if (selectedMachine === 'mcc') {
        rows = [
          ['Active Power · KW_ACTIVE_POWER (%MD628)', fmtSensor(csvVals.kw_active_power ?? verifiedLive?.utilities?.kwh, 'kW', 2)],
          ['Total Energy · KWH (%MD3054)', fmtSensor(csvVals.kwh, 'kWh', 0)],
          ['Power Factor · TOTAL_POWER_FACTOR (%MD636)', fmtSensor(csvVals.total_power_factor, '', 3)],
          ['Frequency · FREQUNCY_PAC3200 (%MD608)', fmtSensor(csvVals.frequncy_pac3200, 'Hz', 2)],
        ];
      }
      return rows.map(([k, v]) => (
        <div className="row" key={k}>
          <span>{k}</span>
          <b className={`num ${v === 'Data unavailable' ? 'unavail' : ''}`}>{v}</b>
        </div>
      ));
    }

    if (machineSubTab === 'meters') {
      const csvMeterGroups = sensors
        ? [
            { tag: 'TT_05 · %IW104', label: 'Steam Line Main Header Temp', val: fmtSensor(csvScaled.tt_05_c, '°C', 2) },
            { tag: 'PT_05 · %IW184', label: 'Steam Line Main Header Pressure', val: fmtSensor(csvScaled.pt_05_bar, 'bar', 2) },
            { tag: 'FT1_SAI · %MD8008', label: 'HP Steam Line Flow', val: fmtSensor(csvVals.ft1_sai, 'kg/h', 1) },
            { tag: 'FT3_SAI · %MD8016', label: 'Raw Water Flow', val: fmtSensor(csvVals.ft3_sai, 'm³/h', 2) },
            { tag: 'FT4_SAI · %MD8000', label: 'Soft Water Flow', val: fmtSensor(csvVals.ft4_sai, 'm³/h', 2) },
            { tag: 'FT7_SAI · %MD8020', label: 'Chilled Water Main Header Flow', val: fmtSensor(csvVals.ft7_sai, 'm³/h', 2) },
            { tag: 'FT8_SAI · %MD8024', label: 'Vegetable Oil Flow (FF Line)', val: fmtSensor(csvVals.ft8_sai, 'm³/h', 4) },
            { tag: 'KW_ACTIVE_POWER · %MD628', label: 'PAC3200 Active Power', val: fmtSensor(csvVals.kw_active_power, 'kW', 2) },
            { tag: 'KWH · %MD3054', label: 'PAC3200 Total Energy', val: fmtSensor(csvVals.kwh, 'kWh', 0) },
          ]
        : [];

      if (csvMeterGroups.length && selectedMachine === 'mcc') {
        return csvMeterGroups.map((m) => (
          <div className="inst" key={m.tag}>
            <div className="t1">
              <span>
                <b style={{ color: 'var(--navy)' }}>{m.tag}</b>
              </span>
              <b className={m.val === 'Data unavailable' ? 'unavail' : ''}>{m.val}</b>
            </div>
            <div className="t2">
              <span>{m.label}</span>
              <span>Live PLC sensor tag</span>
            </div>
          </div>
        ));
      }

      const mapped = Object.entries(PLC_TAG_MAP).filter(
        ([, meta]) => meta.machine === selectedMachine
      );
      if (!mapped.length && !csvMeterGroups.length) {
        return (
          <div className="hint">
            No verified PLC instrument tags mapped to this machine. Sensor readings:{' '}
            <b>Data unavailable</b>.
          </div>
        );
      }
      return (mapped.length ? mapped : Object.entries(PLC_TAG_MAP)).map(([k, meta]) => {
        const raw = verifiedLive ? verifiedLive[k] : null;
        const val =
          raw == null
            ? 'Data unavailable'
            : typeof raw === 'boolean'
              ? raw
                ? 'ON (true)'
                : 'OFF (false)'
              : `${fmtv(raw)} ${meta.unit === 'bool' ? '' : meta.unit}`;
        return (
          <div className="inst" key={k}>
            <div className="t1">
              <span>
                <b style={{ color: 'var(--navy)' }}>{meta.address}</b> · {k}
              </span>
              <b className={val === 'Data unavailable' ? 'unavail' : ''}>{val}</b>
            </div>
            <div className="t2">
              <span>{meta.label}</span>
              <span>{verifiedLive ? 'Verified PLC live tag' : 'Disconnected'}</span>
            </div>
          </div>
        );
      });
    }

    if (machineSubTab === 'power' && csvVals.kw_active_power != null) {
      const kw = csvVals.kw_active_power;
      const pf = csvVals.total_power_factor;
      return [
        ['Active Power · KW_ACTIVE_POWER (%MD628)', fmtSensor(kw, 'kW', 2)],
        ['Power Factor · TOTAL_POWER_FACTOR (%MD636)', fmtSensor(pf, '', 3)],
        ...(csvVals.kva != null ? [['Apparent Power · KVA (%MD624)', fmtSensor(csvVals.kva, 'kVA', 2)]] : []),
        ...(csvVals.reactive_power != null ? [['Reactive Power · REACTIVE_POWER (%MD632)', fmtSensor(csvVals.reactive_power, 'kVAr', 2)]] : []),
        ...(csvVals.kwh != null ? [['Cumulative Energy · KWH (%MD3054)', fmtSensor(csvVals.kwh, 'kWh', 0)]] : []),
        ...(csvVals.frequncy_pac3200 != null ? [['Frequency · FREQUNCY_PAC3200 (%MD608)', fmtSensor(csvVals.frequncy_pac3200, 'Hz', 2)]] : []),
        ...(csvVals.voltage_p_p != null ? [['Phase-Phase Volts (%MD512/516/520)', `${Number(csvVals.voltage_p_p).toFixed(1)} / ${Number(csvVals.voltage_p2_p2 || 0).toFixed(1)} / ${Number(csvVals.voltage_p3_p3 || 0).toFixed(1)} V`]] : []),
        ...(csvVals.voltage_1_p_n != null ? [['Phase-Neutral Volts (%MD500/504/508)', `${Number(csvVals.voltage_1_p_n).toFixed(1)} / ${Number(csvVals.voltage_2_p_n || 0).toFixed(1)} / ${Number(csvVals.voltage_3_p_n || 0).toFixed(1)} V`]] : []),
        ...(csvVals.current_1 != null
          ? [['Phase Currents · CURRENT-1/2/3 (%MD524/528/532)', `${Number(csvVals.current_1).toFixed(1)} / ${Number(csvVals.current_2 || 0).toFixed(1)} / ${Number(csvVals.current_3 || 0).toFixed(1)} A`]]
          : []),
      ].map(([k, v]) => (
        <div className="row" key={k}>
          <span>{k}</span>
          <b className="num">{v}</b>
        </div>
      ));
    }

    return (
      <div className="hint">
        Power monitor tags (`PAC3200`) unavailable until PLC connects. Status:{' '}
        <b>Data unavailable</b>.
      </div>
    );
  };

  return (
    <>
      <div id="stage" ref={stageRef}>
        <div id="labels" ref={labelsRef} />
      </div>

      {loading && (
        <div id="loading">Connecting to Siemens PLC & PostgreSQL…</div>
      )}

      {active && critAlarm && (
        <div id="banner" className={critAlarm.s === 'c' ? 'es' : 'il'} role="alert">
          {critAlarm.t} — {critAlarm.d}
        </div>
      )}

      {active && (
        <aside className="panel" id="kpi">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span className={stateClass} id="state">
              <i />
              <span>{stateText}</span>
            </span>
            <span className="clock">
              Last PLC update
              <b className="num">{fmtTime(live?.timestamp)}</b>
            </span>
          </div>

          <div className="ph">
            {sensors ? `Verified PLC Sensors (${sensors.summary?.validCount ?? 175} tags)` : 'Verified PLC Sensors'}
          </div>
          <div className="row">
            <span>
              Temperature <small style={{ color: '#64748b' }}>(TT_05 · %IW104)</small>
            </span>
            <b className={`num ${tempVal === 'Data unavailable' ? 'unavail' : ''}`}>
              {tempVal}
            </b>
          </div>
          <div className="row">
            <span>
              Pressure <small style={{ color: '#64748b' }}>(PT_05 · %IW184)</small>
            </span>
            <b className={`num ${presVal === 'Data unavailable' ? 'unavail' : ''}`}>
              {presVal}
            </b>
          </div>
          <div className="row">
            <span>
              Active Power <small style={{ color: '#64748b' }}>(KW · %MD628)</small>
            </span>
            <b className={`num ${csvVals.kw_active_power == null ? 'unavail' : ''}`}>
              {csvVals.kw_active_power != null ? `${Number(csvVals.kw_active_power).toFixed(1)} kW` : 'Data unavailable'}
            </b>
          </div>
          <div className="row">
            <span>
              Fault channels <small style={{ color: '#64748b' }}>(*_FLT)</small>
            </span>
            <b className={`num ${!sensors || activeFaults.length ? 'unavail' : ''}`}>
              {!sensors ? 'Data unavailable' : activeFaults.length ? `${activeFaults.length} active` : '0 faults'}
            </b>
          </div>

          <div className="ph">Production now</div>
          <div className="big">
            <div className="kc hero">
              <span>Frozen fries</span>
              <b className="num">
                <span className={todayKpis.fgMt > 0 ? '' : 'unavail'}>
                  {todayKpis.fgMt > 0 ? todayKpis.fgMt.toFixed(2) : 'Data unavailable'}
                </span>
                {todayKpis.fgMt > 0 && (
                  <small> MT{verifiedLive?.simulated ? ' (Live/DB)' : ' (DB today)'}</small>
                )}
              </b>
              <em>
                {plcConnected
                  ? 'Live PLC sensors'
                  : 'Waiting for Siemens PLC'}
              </em>
            </div>
            <div className="kc">
              <span>Raw potato</span>
              <b className="num">
                <span className={todayKpis.potMt > 0 ? '' : 'unavail'}>
                  {todayKpis.potMt > 0
                    ? todayKpis.potMt.toFixed(2)
                    : 'Data unavailable'}
                </span>
                {todayKpis.potMt > 0 && (
                  <small> MT{verifiedLive?.simulated ? ' (Live/DB)' : ' (DB today)'}</small>
                )}
              </b>
            </div>
            <div className="kc">
              <span>Yield</span>
              <b className="num">
                <span className={todayKpis.yieldPct > 0 ? '' : 'unavail'}>
                  {todayKpis.yieldPct > 0
                    ? todayKpis.yieldPct.toFixed(1)
                    : 'Data unavailable'}
                </span>
                {todayKpis.yieldPct > 0 && <small>%</small>}
              </b>
            </div>
          </div>

          <div className="ph">Utilities</div>
          {[
            [
              'Electricity',
              verifiedLive?.utilities?.kwh != null
                ? `${Number(verifiedLive.utilities.kwh).toFixed(0)} kW`
                : 'Data unavailable',
            ],
            [
              'Steam',
              verifiedLive?.utilities?.steam != null
                ? `${Number(verifiedLive.utilities.steam).toFixed(2)} t/h`
                : 'Data unavailable',
            ],
            [
              'Fresh water',
              verifiedLive?.utilities?.freshWater != null
                ? `${Number(verifiedLive.utilities.freshWater).toFixed(1)} m³/h`
                : 'Data unavailable',
            ],
            [
              'Hot water',
              verifiedLive?.utilities?.hotWater != null
                ? `${Number(verifiedLive.utilities.hotWater).toFixed(1)} m³/h`
                : 'Data unavailable',
            ],
            [
              'Chilled water',
              verifiedLive?.utilities?.chilledWater != null
                ? `${Number(verifiedLive.utilities.chilledWater).toFixed(1)} m³/h`
                : 'Data unavailable',
            ],
            [
              'Palm oil',
              verifiedLive?.utilities?.palmOil != null
                ? `${Number(verifiedLive.utilities.palmOil).toFixed(1)} L/h`
                : 'Data unavailable',
            ],
          ].map(([u, val]) => (
            <div className="row" key={u}>
              <span>{u}</span>
              <b className={`num ${val === 'Data unavailable' ? 'unavail' : ''}`}>
                {val}
              </b>
            </div>
          ))}

          <div className="ph">Conversion cost</div>
          {todayKpis.tc > 0 && todayKpis.fgMt > 0 ? (
            <>
              <b className="num">
                ₹{inr(todayKpis.tc / todayKpis.fgMt)} /MT (from DB entries)
              </b>
              <div className="cbar">
                {[
                  ['Electricity', todayKpis.cKwh, '#f2a600'],
                  ['Water', todayKpis.cWat, '#20a37a'],
                  ['Palm oil', todayKpis.cOil, '#e2b012'],
                ]
                  .filter(([, v]) => v > 0)
                  .map(([n, v, c]) => (
                    <i
                      key={n}
                      style={{
                        width: `${(v / todayKpis.tc) * 100}%`,
                        background: c,
                      }}
                      title={n}
                    />
                  ))}
              </div>
              <div>
                {[
                  ['Electricity', todayKpis.cKwh, '#f2a600'],
                  ['Water', todayKpis.cWat, '#20a37a'],
                  ['Palm oil', todayKpis.cOil, '#e2b012'],
                ]
                  .filter(([, v]) => v > 0)
                  .map(([n, v, c]) => (
                    <div
                      key={n}
                      className="row"
                      style={{ padding: '2px 0', border: 0 }}
                    >
                      <span>
                        <i style={{ background: c }} />
                        {n}
                      </span>
                      <b className="num">₹{inr(v / todayKpis.fgMt)}/MT</b>
                    </div>
                  ))}
              </div>
            </>
          ) : todayKpis.tc > 0 ? (
            <b className="num">
              ₹{inr(todayKpis.tc)} recorded (awaiting Fries DB entry)
            </b>
          ) : (
            <>
              <b className="num unavail">Data unavailable</b>
              <div className="hint">
                Calculated from PostgreSQL entries × configured rates once
                production/consumption is logged.
              </div>
            </>
          )}

          <div className="ph">Database totals (selected / today)</div>
          <div className="row">
            <span>Fries made</span>
            <b className={`num ${todayKpis.fgKg > 0 ? '' : 'unavail'}`}>
              {todayKpis.fgKg > 0
                ? `${(todayKpis.fgKg / 1000).toFixed(2)} MT`
                : 'Data unavailable'}
            </b>
          </div>
          <div className="row">
            <span>Electricity</span>
            <b className={`num ${todayKpis.kwh > 0 ? '' : 'unavail'}`}>
              {todayKpis.kwh > 0 ? `${inr(todayKpis.kwh)} kWh` : 'Data unavailable'}
            </b>
          </div>
          <div className="row">
            <span>Steam</span>
            <b className={`num ${todayKpis.steamMt > 0 ? '' : 'unavail'}`}>
              {todayKpis.steamMt > 0
                ? `${todayKpis.steamMt.toFixed(2)} MT`
                : 'Data unavailable'}
            </b>
          </div>
          <div className="row">
            <span>Water</span>
            <b className={`num ${todayKpis.watL > 0 ? '' : 'unavail'}`}>
              {todayKpis.watL > 0
                ? `${(todayKpis.watL / 1000).toFixed(2)} KL`
                : 'Data unavailable'}
            </b>
          </div>
          <div className="row">
            <span>Palm oil</span>
            <b className={`num ${todayKpis.oilL > 0 ? '' : 'unavail'}`}>
              {todayKpis.oilL > 0 ? `${inr(todayKpis.oilL)} L` : 'Data unavailable'}
            </b>
          </div>
        </aside>
      )}

      {active && (
        <aside className="panel" id="ctl">
          <div className="tabs">
            <button
              type="button"
              className={ctlTab === 'c' ? 'on' : ''}
              onClick={() => setCtlTab('c')}
            >
              Monitors
            </button>
            <button
              type="button"
              className={ctlTab === 'm' ? 'on' : ''}
              onClick={() => setCtlTab('m')}
            >
              Machine
            </button>
            <button
              type="button"
              className={ctlTab === 'a' ? 'on' : ''}
              onClick={() => setCtlTab('a')}
            >
              Alarms
              {alarms.length > 0 && <span className="cnt">{alarms.length}</span>}
            </button>
          </div>

          <div className={`tp ${ctlTab === 'c' ? 'on' : ''}`}>
            <div
              className="row"
              style={{
                background: '#eef6fc',
                border: '1px solid #c5dff5',
                borderRadius: 10,
                padding: '8px 10px',
                marginBottom: 10,
              }}
            >
              <span style={{ fontWeight: 700, color: 'var(--navy)' }}>
                PLC Access Mode
              </span>
              <span className="chip c-i">Read-Only</span>
            </div>
            <div className="row" style={{ marginBottom: 10 }}>
              <span>Telemetry stream</span>
              <span className="chip c-ok">Live 1s (Socket.IO)</span>
            </div>

            {INITIAL_LOOPS.map((l) => {
              const csvLoopValMap = {
                peel: csvScaled.pt_05_bar,
                hw: csvScaled.tt_05_c,
                fry: csvScaled.tt_07_c,
                chw: csvScaled.tt_03_c,
              };
              const csvTagLabels = {
                peel: 'PT_05 · %IW184',
                hw: 'TT_05 · %IW104',
                fry: 'TT_07 · %IW108',
                chw: 'TT_03 · %IW100',
              };
              const csvVal = sensors ? csvLoopValMap[l.key] : null;
              const pv = verifiedLive
                ? csvVal ?? (l.plcKey ? verifiedLive[l.plcKey] : null)
                : null;
              const isAl = alarms.some((a) => a.eq === l.own && a.s !== 'i');
              return (
                <div
                  key={l.key}
                  className={`loop ${isAl ? 'alarm' : ''}`}
                >
                  <div className="lh">
                    <div>
                      <b>{l.nm}</b>
                      <small>{csvVal != null && csvTagLabels[l.key] ? csvTagLabels[l.key] : l.tag}</small>
                    </div>
                    <div className="pv num">
                      <span className={`v ${pv != null ? '' : 'unavail'}`}>
                        {pv != null
                          ? Number(pv).toFixed(l.unit === 'bar' ? 2 : 1)
                          : 'Data unavailable'}
                      </span>
                      <small>{l.unit}</small>
                    </div>
                  </div>
                  <div className="lr">
                    <span style={{ width: 46 }}>Access</span>
                    <span className={l.plcKey || csvVal != null || pv != null ? 'chip c-i' : 'unavail'}>
                      {l.plcKey || csvVal != null
                        ? 'Read-only live PLC tag'
                        : pv != null
                          ? 'Generated test value'
                          : 'Data unavailable'}
                    </span>
                  </div>
                </div>
              );
            })}

            {sensors && (
              <div style={{ marginTop: 12 }}>
                <div className="ph">Plant Field Sensors (Live PLC → DB)</div>
                <div style={{ maxHeight: 240, overflowY: 'auto', paddingRight: 4 }}>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
                    const k = `tt_${String(i).padStart(2, '0')}_c`;
                    return (
                      <div className="row" key={k}>
                        <span>TT_0{i} <small style={{ color: '#64748b' }}>(°C)</small></span>
                        <b className="num">
                          {csvScaled[k] != null ? `${Number(csvScaled[k]).toFixed(2)} °C` : 'Data unavailable'}
                        </b>
                      </div>
                    );
                  })}
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => {
                    const pad = String(i).padStart(2, '0');
                    const k = `pt_${pad}_bar`;
                    return (
                      <div className="row" key={k}>
                        <span>PT_{pad} <small style={{ color: '#64748b' }}>(bar)</small></span>
                        <b className="num">
                          {csvScaled[k] != null ? `${Number(csvScaled[k]).toFixed(2)} bar` : 'Data unavailable'}
                        </b>
                      </div>
                    );
                  })}
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => {
                    const k = `ft${i}_sai`;
                    return (
                      <div className="row" key={k}>
                        <span>FT{i}_SAI</span>
                        <b className="num">
                          {csvVals[k] != null ? `${Number(csvVals[k]).toFixed(2)}` : 'Data unavailable'}
                        </b>
                      </div>
                    );
                  })}
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => {
                    const k = `ft_0${i}_total`;
                    return (
                      <div className="row" key={k}>
                        <span>FT_0{i}_TOTAL</span>
                        <b className="num">
                          {csvVals[k] != null ? `${Number(csvVals[k]).toFixed(1)}` : 'Data unavailable'}
                        </b>
                      </div>
                    );
                  })}
                  {[
                    ['KW_ACTIVE_POWER', 'kw_active_power', 'kW', 2],
                    ['KWH', 'kwh', 'kWh', 0],
                    ['KVA', 'kva', 'kVA', 2],
                    ['REACTIVE_POWER', 'reactive_power', 'kVAr', 2],
                    ['TOTAL_POWER_FACTOR', 'total_power_factor', '', 3],
                    ['FREQUNCY_PAC3200', 'frequncy_pac3200', 'Hz', 2],
                    ['VOLTAGE-1 P-N', 'voltage_1_p_n', 'V', 1],
                    ['VOLTAGE-2 P-N', 'voltage_2_p_n', 'V', 1],
                    ['VOLTAGE-3 P-N', 'voltage_3_p_n', 'V', 1],
                    ['CURRENT-1', 'current_1', 'A', 1],
                    ['CURRENT-2', 'current_2', 'A', 1],
                    ['CURRENT-3', 'current_3', 'A', 1],
                    ['SP_PID1', 'sp_pid1', '', 2],
                    ['SP_PID2', 'sp_pid2', '', 2],
                    ['PID_1', 'pid_1', '', 0],
                    ['PID_2', 'pid_2', '', 0],
                  ].map(([lbl, key, unit, dec]) => (
                    <div className="row" key={key}>
                      <span>{lbl}</span>
                      <b className="num">
                        {csvVals[key] != null
                          ? `${Number(csvVals[key]).toFixed(dec)}${unit ? ` ${unit}` : ''}`
                          : 'Data unavailable'}
                      </b>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className={`tp ${ctlTab === 'm' ? 'on' : ''}`}>
            {!selMeta ? (
              <div className="hint">
                Click a machine in the 3D view to see its readings.
              </div>
            ) : (
              <div>
                <div className="mh">
                  <div>
                    <div
                      style={{
                        fontSize: 11,
                        color: 'var(--text3)',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '.07em',
                      }}
                    >
                      {selMeta.area}
                    </div>
                    <h3>{selMeta.name}</h3>
                  </div>
                  <span className={selChip.cls}>{selChip.text}</span>
                </div>
                <div className="mdesc">{selMeta.desc}</div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    marginBottom: 10,
                  }}
                >
                  <span className="chip c-i">Read-Only Telemetry</span>
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => sceneCtrlRef.current?.focusMachine(selectedMachine)}
                  >
                    Focus camera
                  </button>
                </div>
                <div className="msub">
                  {[
                    ['live', 'Live'],
                    ['power', 'Power'],
                    ['meters', 'Meters'],
                  ].map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      className={machineSubTab === k ? 'on' : ''}
                      onClick={() => setMachineSubTab(k)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div>{renderMachineTags()}</div>
              </div>
            )}
          </div>

          <div className={`tp ${ctlTab === 'a' ? 'on' : ''}`}>
            <div>
              {alarms.length ? (
                alarms.map((a, idx) => (
                  <div
                    key={idx}
                    className={`alarm ${a.s}`}
                    onClick={() => {
                      if (a.eq) {
                        setSelectedMachine(a.eq);
                        setCtlTab('m');
                        sceneCtrlRef.current?.focusMachine(a.eq);
                      }
                    }}
                  >
                    <span>{a.s === 'c' ? '■' : a.s === 'w' ? '▲' : 'ℹ'}</span>
                    <div>
                      <b>{a.t}</b>
                      {a.d}
                    </div>
                  </div>
                ))
              ) : (
                <div className="hint" style={{ fontSize: 13 }}>
                  No active alarms.
                </div>
              )}
            </div>
            <div className="log">
              {events.length ? (
                events.slice(0, 40).map((ev, i) => {
                  const cls =
                    ev.severity === 'critical' || ev.severity === 'error'
                      ? 'c'
                      : ev.severity === 'warning'
                        ? 'w'
                        : ev.severity === 'info'
                          ? 'g'
                          : '';
                  return (
                    <div key={ev.id || i} className={cls}>
                      <em>{fmtTime(ev.recorded_at)}</em>
                      <span>{ev.message}</span>
                    </div>
                  );
                })
              ) : (
                <div className="hint" style={{ padding: 6 }}>
                  No PLC events recorded yet.
                </div>
              )}
            </div>
          </div>
        </aside>
      )}

      {active && (
        <div id="cams">
          {[
            ['overview', 'Overview'],
            ['raw', 'Raw'],
            ['process', 'Process'],
            ['fry', 'Frying'],
            ['pack', 'Packing'],
            ['util', 'Utilities'],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              className={activeCam === k ? 'on' : ''}
              onClick={() => {
                setTourActive(false);
                setActiveCam(k);
                sceneCtrlRef.current?.flyToCam(k);
              }}
            >
              {lbl}
            </button>
          ))}
          <span className="sp" />
          <button
            type="button"
            onClick={() => setTourActive((t) => !t)}
          >
            {tourActive ? '■ Stop tour' : '▶ Tour'}
          </button>
          <button
            type="button"
            onClick={() => setHidePanels((p) => !p)}
          >
            {hidePanels ? 'Show panels' : 'Hide panels'}
          </button>
          <button
            type="button"
            onClick={() => setHideLabels((l) => !l)}
          >
            {hideLabels ? 'Labels off' : 'Labels on'}
          </button>
        </div>
      )}
    </>
  );
}
