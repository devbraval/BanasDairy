import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { plcService } from '../services/plcService';
import { getStoredAdminToken, setStoredAdminToken } from '../services/api';
import { configService } from '../services/configService';
import { entriesService } from '../services/entriesService';
import { createPlcSocket } from '../services/socketService';
import { DEFAULT_RATES } from '../config/plcTags';

const PlcContext = createContext(null);

const DEFAULT_SHIFTS = [
  { id: 'A', name: 'A', start: 6, in_charge: 'Not assigned', qa_lead: 'Not assigned', tech_lead: 'Not assigned' },
];

const DEFAULT_RULES = [
  { id: 'r1', box: 'Box', packet: 'Packet', n: 10, kg: 2.5, size: 2.5, unit: 'kg', is_primary: true },
];

export function PlcProvider({ children }) {
  const [wsConnected, setWsConnected] = useState(false);
  const [plcConnected, setPlcConnected] = useState(false);
  const [dbConnected, setDbConnected] = useState(false);
  const [pollerRunning, setPollerRunning] = useState(false);
  const [live, setLive] = useState(null);
  const [status, setStatus] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [storedTick, setStoredTick] = useState(0);

  const [shifts, setShifts] = useState(DEFAULT_SHIFTS);
  const [cfg, setCfg] = useState({
    itemsAll: [],
    rules: DEFAULT_RULES,
    primary: 'r1',
    units: { mass: [], volume: [], energy: [] },
    rates: { ...DEFAULT_RATES },
  });
  const [docs, setDocs] = useState([]);
  const [quickEntries, setQuickEntries] = useState([]);
  const [sensorScales, setSensorScales] = useState({});
  const [tagCatalog, setTagCatalog] = useState([]);
  const [tagSource, setTagSource] = useState('sensors');
  const [adminUser, setAdminUser] = useState(null);

  const applyConfigPayload = useCallback((payload, allItemsList = null) => {
    if (!payload) return;
    if (Array.isArray(payload.shifts) && payload.shifts.length) {
      setShifts(payload.shifts);
    }
    setCfg((prev) => {
      const next = { ...prev };
      if (Array.isArray(payload.rules) && payload.rules.length) {
        next.rules = payload.rules;
        const prim = payload.rules.find((r) => r.is_primary) || payload.rules[0];
        next.primary = prim.id;
      }
      if (Array.isArray(payload.units)) {
        const grouped = { mass: [], volume: [], energy: [] };
        payload.units.forEach((u) => {
          if (grouped[u.kind]) grouped[u.kind].push(u);
        });
        next.units = grouped;
      }
      if (Array.isArray(payload.rates)) {
        const rMap = { ...DEFAULT_RATES };
        payload.rates.forEach((x) => {
          rMap[x.key] = Number(x.rate);
        });
        next.rates = rMap;
        next.ratesList = payload.rates;
      }
      if (Array.isArray(allItemsList)) {
        next.itemsAll = allItemsList;
      } else if (Array.isArray(payload.items)) {
        next.itemsAll = payload.items;
      }
      return next;
    });
  }, []);

  const refreshStatusAndLive = useCallback(async () => {
    try {
      const [stRes, evRes] = await Promise.all([
        plcService.getStatus(),
        plcService.getEvents(40),
      ]);
      const st = stRes.data;
      setStatus(st);
      setPlcConnected(Boolean(st?.plc?.connected));
      setDbConnected(Boolean(st?.database?.connected));
      setPollerRunning(Boolean(st?.poller?.running));
      setEvents(Array.isArray(evRes.data) ? evRes.data : []);
    } catch (err) {
      setError(err.message);
    }

    try {
      const lvRes = await plcService.getLive();
      setLive(lvRes.data || null);
      setPlcConnected(Boolean(lvRes.plcConnected));
      setError(null);
    } catch {
      // Backend returns 503 until the first PLC poll cycle finishes
    }
  }, []);

  const refreshConfig = useCallback(async () => {
    const [cfgRes, allItemsRes] = await Promise.all([
      configService.getConfig(),
      configService.getAllItems(true),
    ]);
    applyConfigPayload(cfgRes.data, allItemsRes.data);
  }, [applyConfigPayload]);

  const refreshEntries = useCallback(async () => {
    const res = await entriesService.getEntries();
    setDocs(Array.isArray(res.data) ? res.data : []);
  }, []);

  const refreshQuickEntries = useCallback(async () => {
    const res = await entriesService.getQuickEntries();
    setQuickEntries(Array.isArray(res.data) ? res.data : []);
  }, []);

  const refreshSensorScales = useCallback(async () => {
    const res = await plcService.getSensorScales();
    setSensorScales(res.data && typeof res.data === 'object' ? res.data : {});
  }, []);

  const refreshTags = useCallback(async () => {
    const res = await plcService.getTags();
    setTagCatalog(Array.isArray(res.data) ? res.data : []);
    if (res.tagSource) setTagSource(res.tagSource);
  }, []);

  const refreshAdminSession = useCallback(async () => {
    if (!getStoredAdminToken()) {
      setAdminUser(null);
      return;
    }
    try {
      const res = await plcService.getAdminMe();
      if (res?.authenticated && res?.user) {
        setAdminUser(res.user);
      } else {
        setStoredAdminToken('');
        setAdminUser(null);
      }
    } catch {
      setAdminUser(null);
    }
  }, []);

  const loginAdmin = useCallback(async (username, password) => {
    const res = await plcService.loginAdmin(username, password);
    if (res?.token) {
      setStoredAdminToken(res.token);
      setAdminUser(res.user || { username, role: 'admin' });
    }
    return res;
  }, []);

  const logoutAdmin = useCallback(() => {
    setStoredAdminToken('');
    setAdminUser(null);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        await Promise.all([
          refreshStatusAndLive(),
          refreshConfig(),
          refreshEntries(),
          refreshQuickEntries(),
          refreshSensorScales(),
          refreshTags(),
          refreshAdminSession(),
        ]);
        if (active) setError(null);
      } catch (err) {
        if (active) setError('Initial backend sync failed: ' + err.message);
      } finally {
        if (active) setLoading(false);
      }
    })();

    const socket = createPlcSocket({
      onConnect: () => {
        if (!active) return;
        setWsConnected(true);
        setError(null);
        refreshStatusAndLive();
        refreshConfig().catch(() => {});
        refreshEntries().catch(() => {});
        refreshQuickEntries().catch(() => {});
        refreshSensorScales().catch(() => {});
        refreshTags().catch(() => {});
      },
      onDisconnect: () => {
        if (!active) return;
        setWsConnected(false);
      },
      onConnectError: (err) => {
        if (!active) return;
        setWsConnected(false);
        setError('Socket.IO error: ' + (err?.message || 'connection failed'));
      },
      onStatus: (st) => {
        if (!active) return;
        setStatus(st);
        setPlcConnected(Boolean(st?.plc?.connected));
        setDbConnected(Boolean(st?.database?.connected));
        setPollerRunning(Boolean(st?.poller?.running));
      },
      onData: (reading) => {
        if (!active) return;
        setLive(reading);
        setError(null);
        setPlcConnected(true);
      },
      onStored: () => {
        if (!active) return;
        setStoredTick((t) => t + 1);
      },
      onError: (e) => {
        if (!active) return;
        setError(e?.message || 'PLC communication error');
      },
      onEvent: (ev) => {
        if (!active) return;
        setEvents((prev) => [ev, ...prev].slice(0, 50));
        setStoredTick((t) => t + 1);
      },
      onConfigUpdated: () => {
        if (!active) return;
        refreshConfig().catch(() => {});
      },
      onEntriesUpdated: (list) => {
        if (!active) return;
        if (Array.isArray(list)) setDocs(list);
      },
      onQuickEntriesUpdated: (list) => {
        if (!active) return;
        if (Array.isArray(list)) setQuickEntries(list);
      },
      onSensorScalesUpdated: (map) => {
        if (!active) return;
        if (map && typeof map === 'object') setSensorScales(map);
      },
      onTagsUpdated: (catalog) => {
        if (!active) return;
        if (Array.isArray(catalog)) setTagCatalog(catalog);
      },
    });

    const fallbackTimer = setInterval(() => {
      if (!socket.connected) {
        refreshStatusAndLive();
      }
    }, 5000);

    return () => {
      active = false;
      clearInterval(fallbackTimer);
      socket.disconnect();
    };
  }, [refreshConfig, refreshEntries, refreshQuickEntries, refreshStatusAndLive, refreshSensorScales, refreshTags, refreshAdminSession]);

  const alarms = useMemo(() => {
    const list = [];
    if (!wsConnected) {
      list.push({
        s: 'w',
        t: 'Socket.IO disconnected',
        d: 'Waiting for automatic reconnection to Node.js backend.',
        eq: null,
      });
    }
    if (!dbConnected) {
      list.push({
        s: 'c',
        t: 'PostgreSQL disconnected',
        d: status?.database?.lastError || 'Database health check failed.',
        eq: null,
      });
    }
    const isSimulated = Boolean(live?.simulated && !live?.isStale);

    if (!plcConnected && !isSimulated) {
      list.push({
        s: 'c',
        t: 'Siemens PLC disconnected',
        d: status?.plc?.lastError || 'No active S7 connection to PLC.',
        eq: 'mcc',
      });
    } else if (!live) {
      list.push({
        s: 'w',
        t: 'Waiting for first PLC reading',
        d: 'Connected to PLC, awaiting first verified tag poll.',
        eq: null,
      });
    } else if (live.isStale) {
      list.push({
        s: 'w',
        t: 'PLC data is stale',
        d: `Last reading age ${Math.round((live.ageMs || 0) / 1000)} s exceeds threshold.`,
        eq: null,
      });
    } else if (isSimulated) {
      list.push({
        s: 'i',
        t: 'Generated sensor test feed active',
        d: 'Live values are streamed by the test data generator.',
        eq: null,
      });
    }
    if (error) {
      list.push({
        s: 'w',
        t: 'Backend / PLC error',
        d: error,
        eq: null,
      });
    }
    if ((plcConnected || isSimulated) && live && !live.isStale) {
      const faultEntries = live.sensors?.faults
        ? Object.entries(live.sensors.faults).filter(([, active]) => Boolean(active))
        : [];
      if (faultEntries.length > 0) {
        list.push({
          s: 'c',
          t: `PLC Fault Channel Active (${faultEntries.map(([name]) => name).join(', ')})`,
          d: 'Channel fault bit (*_FLT) reported active by Siemens PLC.',
          eq: 'mcc',
        });
      }
      if (live.Temperature != null && (live.Temperature > 150 || live.Temperature < 0)) {
        list.push({
          s: 'w',
          t: `Temperature out of nominal band (${live.Temperature.toFixed(1)} °C)`,
          d: 'Steam header temperature TT_05 (%IW104) exceeded check threshold (0–150 °C).',
          eq: 'blancher',
        });
      }
      if (live.Pressure != null && (live.Pressure > 20 || live.Pressure < 0)) {
        list.push({
          s: 'w',
          t: `Pressure out of nominal band (${live.Pressure.toFixed(2)} bar)`,
          d: 'Steam header pressure PT_05 (%IW184) exceeded check threshold (0–20 bar).',
          eq: 'peeler',
        });
      }
    }
    return list;
  }, [wsConnected, dbConnected, plcConnected, live, status, error]);

  const hasLiveSignal = Boolean(
    (plcConnected || live?.simulated) && live && !live.isStale
  );

  const isLineActive = Boolean(hasLiveSignal && live.MotorStatus === true);

  const verifiedLive = hasLiveSignal ? live : null;

  const value = {
    wsConnected,
    plcConnected,
    dbConnected,
    pollerRunning,
    live,
    verifiedLive,
    status,
    events,
    alarms,
    isLineActive,
    loading,
    error,
    storedTick,
    shifts,
    cfg,
    docs,
    setDocs,
    quickEntries,
    setQuickEntries,
    refreshStatusAndLive,
    refreshConfig,
    refreshEntries,
    refreshQuickEntries,
    sensorScales,
    setSensorScales,
    refreshSensorScales,
    tagCatalog,
    tagSource,
    refreshTags,
    adminUser,
    loginAdmin,
    logoutAdmin,
  };

  return <PlcContext.Provider value={value}>{children}</PlcContext.Provider>;
}

export function usePlcContext() {
  const ctx = useContext(PlcContext);
  if (!ctx) {
    throw new Error('usePlcContext must be used inside a PlcProvider');
  }
  return ctx;
}
