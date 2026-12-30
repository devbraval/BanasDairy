export const inr = (v, d = 0) =>
  Number(v).toLocaleString('en-IN', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const fnum = (v) => (Number.isInteger(v) ? inr(v, 0) : inr(v, 2));

export const fmtTime = (ts) => {
  if (!ts) return '--:--:--';
  const d = new Date(ts);
  return Number.isNaN(d.getTime())
    ? '--:--:--'
    : d.toLocaleTimeString('en-GB', { hour12: false });
};

export const fmtDt = (ts) => {
  if (!ts) return 'Data unavailable';
  const d = new Date(ts);
  return Number.isNaN(d.getTime())
    ? 'Data unavailable'
    : d.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      });
};

export const fmtv = (v) =>
  v == null
    ? 'Data unavailable'
    : Math.abs(v) >= 100
      ? inr(v)
      : Math.abs(v) >= 10
        ? Number(v).toFixed(1)
        : Number(v).toFixed(2);

export const h12 = (h) =>
  String(h % 12 || 12).padStart(2, '0') + ':00 ' + (h < 12 ? 'AM' : 'PM');

export const h12s = (h) => (h % 12 || 12) + ' ' + (h < 12 ? 'AM' : 'PM');

export const t12 = (t) => {
  const [h, m] = t.split(':').map(Number);
  return (
    String(h % 12 || 12).padStart(2, '0') +
    ':' +
    String(m).padStart(2, '0') +
    ' ' +
    (h < 12 ? 'AM' : 'PM')
  );
};

export const hhmm = (d) =>
  String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');

export const isoD = (d) =>
  d.getFullYear() +
  '-' +
  String(d.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(d.getDate()).padStart(2, '0');

export const dsh = (d) =>
  d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });

export const dstr = (d) =>
  d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

export const addDay = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

export const hrOpts = () =>
  Array.from({ length: 12 }, (_, i) => [
    String(i + 1),
    String(i + 1).padStart(2, '0'),
  ]);

export const minOpts = () =>
  Array.from({ length: 12 }, (_, i) => [
    String(i * 5),
    String(i * 5).padStart(2, '0'),
  ]);

export const h24 = (h, ap) => (Number(h) % 12) + (ap === 'PM' ? 12 : 0);

export const pl = (n, c = 2) =>
  c === 1 ? n : /(ch|sh|s|x|z)$/i.test(n) ? n + 'es' : n + 's';

export const KBASE = { mass: 'kg', volume: 'L', energy: 'kWh' };
export const MKIND = { potato: 'mass', fries: 'mass', water: 'volume', power: 'energy' };
export const BASEU = { potato: 'kg', fries: 'kg', water: 'L', power: 'kWh' };
export const MLAB = {
  potato: 'kg (weight)',
  water: 'L (volume)',
  power: 'kWh (energy)',
  fries: 'kg, boxes and packets',
  other: 'Other (type your own unit)',
};
export const DEF_BOX = [
  'Box',
  'Carton',
  'Master carton',
  'Case',
  'Crate',
  'Tray',
  'Pallet',
];
export const DEF_PKT = ['Packet', 'Pouch', 'Bag', 'Sachet', 'Pack', 'Tub'];
export const IHEADS = ['Production', 'Consumption', 'Wastage'];
export const MTY = ['Production', 'Consumption', 'Wastage'];
export const FLOWU = { potato: { 'kg/h': 1 }, water: { 'm³/h': 1000 } };

export const ECAT = {
  Potato: [
    ['pot_in', 'Potato received at gate', 'MT'],
    ['pot_fed', 'Potato given to the line', 'MT'],
    ['pot_trash', 'Potato trashed (peel, rot, waste)', 'MT'],
    ['pot_rej', 'Potato rejected at gate', 'MT'],
    ['pot_byp', 'Fines / starch by-product', 'MT'],
  ],
  'Bags & cartons': [
    ['bag_in', 'Packing bags received', 'bags'],
    ['bag_used', 'Packing bags used', 'bags'],
    ['bag_bad', 'Bags damaged or wasted', 'bags'],
    ['ctn_used', 'Cartons used', 'nos'],
    ['ctn_bad', 'Cartons damaged or wasted', 'nos'],
  ],
  'Palm oil': [
    ['oil_in', 'Palm oil received', 'L'],
    ['oil_used', 'Palm oil issued to fryer', 'L'],
    ['oil_waste', 'Used oil discarded', 'L'],
  ],
  'Other materials': [
    ['mat_fuel', 'Boiler fuel (biomass / coal)', 'kg'],
    ['mat_sapp', 'SAPP (colour retention)', 'kg'],
    ['mat_dex', 'Dextrose', 'kg'],
    ['mat_salt', 'Salt', 'kg'],
    ['mat_af', 'Antifoam (silicone)', 'L'],
    ['mat_caus', 'Caustic soda (CIP)', 'kg'],
    ['mat_acid', 'Nitric acid (CIP)', 'L'],
    ['mat_san', 'Sanitiser (chlorine)', 'L'],
    ['mat_tape', 'Carton tape', 'rolls'],
    ['mat_lab', 'Labels', 'nos'],
    ['mat_nh3', 'Ammonia top-up (refrigerant)', 'kg'],
  ],
  'Finished goods': [
    ['fg_pack', 'Fries packed', 'MT'],
    ['fg_rej', 'Fries rejected or reworked', 'MT'],
    ['fg_disp', 'Fries dispatched', 'MT'],
  ],
  Temperature: [
    ['t_cold', 'Cold store', '°C'],
    ['t_oil', 'Fryer oil', '°C'],
    ['t_iqf', 'IQF freezer air', '°C'],
    ['t_core', 'Finished fries, core', '°C'],
    ['t_blanch', 'Blancher water', '°C'],
    ['t_amb', 'Room / ambient', '°C'],
  ],
  Pressure: [
    ['p_stm', 'Steam header', 'bar'],
    ['p_peel', 'Steam peeler vessel', 'bar'],
    ['p_wat', 'Water header', 'bar'],
    ['p_pump', 'Pump discharge', 'bar'],
    ['p_nh3s', 'Ammonia suction (chiller)', 'bar'],
    ['p_nh3d', 'Ammonia discharge (chiller)', 'bar'],
    ['p_air', 'Air draft', 'mbar'],
  ],
  Vibration: [
    ['v_drum', 'Destoner & drum washer, drum bearing', 'mm/s'],
    ['v_fan', 'Dryer fan bearing', 'mm/s'],
    ['v_comp', 'Chiller compressor', 'mm/s'],
    ['v_pump', 'Pump bearing', 'mm/s'],
    ['v_shake', 'Defatting shaker deck', 'mm'],
  ],
  Analyser: [
    ['a_o2', 'Boiler flue gas O₂', '%'],
    ['a_tds', 'Water TDS after RO', 'ppm'],
    ['a_tpm', 'Frying oil quality (TPM)', '%'],
    ['a_moist', 'Fries moisture', '%'],
  ],
  Flow: [
    ['f_wat', 'Fresh water', 'm³/h'],
    ['f_stm', 'Main steam', 'kg/h'],
    ['f_oil', 'Oil issued to fryer', 'L/h'],
  ],
  Level: [
    ['l_hop', 'Hopper level', '%'],
    ['l_oil', 'Oil level (fryer or tank)', '%'],
    ['l_wat', 'Water tank level', '%'],
  ],
  Other: [],
};

export const MEAS = [
  ['Temperature', ['Temperature']],
  ['Pressure', ['Pressure']],
  ['Vibration', ['Vibration']],
  ['Analyser', ['Analyser']],
  ['Flow', ['Flow']],
  ['Level', ['Level']],
];

export const isMeas = (cat, unit) =>
  unit === '°C' || MEAS.some((m) => m[0] === cat);

export const entMeas = (e) =>
  e.unit === '°C' ? 'Temperature' : MEAS.some((m) => m[0] === e.cat) ? e.cat : null;

export const shOff = (h, shifts) => (h - (shifts[0]?.start ?? 6) + 24) % 24;

export const shOf = (h, shifts) => {
  const o = shOff(h, shifts);
  let id = shifts[0]?.id || 'A';
  shifts.forEach((x) => {
    if (shOff(x.start, shifts) <= o) id = x.id;
  });
  return id;
};

export const shGet = (id, shifts) => shifts.find((x) => x.id === id) || shifts[0];
export const shN = (id, shifts) => shGet(id, shifts)?.name || id;
export const shEnd = (id, shifts) => {
  const idx = shifts.indexOf(shGet(id, shifts));
  return shifts[(idx + 1) % Math.max(1, shifts.length)]?.start ?? 6;
};
export const dayStart = (shifts) => shifts[0]?.start ?? 6;
export const shLab = (s, shifts) =>
  h12(shGet(s, shifts)?.start ?? 6) + '–' + h12(shEnd(s, shifts));

export function postInfo(ts, shifts) {
  const d = new Date(ts);
  const h = d.getHours();
  const ds = dayStart(shifts);
  const late = h < ds;
  return {
    late,
    shift: shOf(h, shifts),
    biz: new Date(d.getFullYear(), d.getMonth(), d.getDate() - (late ? 1 : 0)),
    post: late
      ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), ds).getTime()
      : ts,
  };
}

export const defaultPeriod = (shifts = [{ start: 6 }]) => {
  const ds = dayStart(shifts);
  const n = new Date();
  const f = new Date(n.getFullYear(), n.getMonth(), n.getDate(), ds, 0, 0, 0);
  if (n.getHours() < ds) f.setDate(f.getDate() - 1);
  return { from: f, to: new Date(f.getTime() + 864e5) };
};

export const fF = (f) => String(+Number(f).toPrecision(7));

export const utab = (k, unitsMap) => {
  const t = {};
  (unitsMap[k] || []).forEach((u) => {
    t[u.name] = Number(u.factor);
  });
  return t;
};

export const szTxt = (r, unitsMap) =>
  r.size
    ? `${fnum(r.size)} ${r.unit}${
        utab('volume', unitsMap)[r.unit] != null && r.kg > 0
          ? ' · ≈ ' + fnum(r.kg) + ' kg'
          : ''
      }`
    : r.kg > 0
      ? fnum(r.kg) + ' kg'
      : '—';

export const headOf = (it) =>
  IHEADS.includes(it?.head) ? it.head : it?.id === 'fries' ? 'Production' : 'Consumption';

export const unitOf = (it) =>
  it?.measure === 'other' ? it.unit || '' : BASEU[it?.measure] || '';

export const usesRatio = (id) => ['potato', 'water', 'power', 'oil'].includes(id);

export const ratioMap = (itemsAll) => {
  const m = { potato: 1.92, water: 3.7, power: 0.2, oil: 0.055 };
  itemsAll.forEach((i) => {
    if (i.ratio > 0) m[i.id] = i.ratio;
  });
  return m;
};

export const itemRule = (it, rules) =>
  it ? rules.find((r) => r.id === it.rule) : null;

export const hasRule = (m) => m === 'potato' || m === 'fries';

export const ruleTxt = (r) =>
  `1 ${r.box} = ${r.n} ${pl(r.packet, r.n)}${r.kg > 0 ? ' × ' + fnum(r.kg) + ' kg' : ''}`;

export const itemG = (it, cfg) => {
  const r =
    itemRule(it, cfg.rules) ||
    (it.measure === 'fries' ? cfg.rules.find((x) => x.id === cfg.primary) : null);
  return r && r.kg > 0 ? +(r.kg * 1000).toFixed(3) : it.pw > 0 ? it.pw : null;
};

export const wtTxt = (g) =>
  g >= 1000 ? +(g / 1000).toFixed(3) + ' kg' : g + ' g';

export const itemLabel = (it, cfg) =>
  it.name +
  (it.measure === 'potato' && itemG(it, cfg) ? ' · ' + wtTxt(itemG(it, cfg)) : '') +
  (it.measure === 'potato' && it.pcs > 0 ? ' · ' + it.pcs + ' pcs' : '');

export const ruleNames = (it, cfg) => {
  if (it.measure !== 'potato') return [];
  const r = itemRule(it, cfg.rules);
  return r ? [r.box, r.packet] : it.pw > 0 ? ['Packet'] : [];
};

export const unitList = (it, cfg) =>
  it.id === 'oil'
    ? ['L', 'kg']
    : it.measure === 'other'
      ? [it.unit || '']
      : Object.keys(utab(MKIND[it.measure], cfg.units)).concat(ruleNames(it, cfg));

export const defUnit = (it, cfg) =>
  unitList(it, cfg).includes(it.du)
    ? it.du
    : it.measure === 'other'
      ? it.unit || ''
      : BASEU[it.measure];

export const typeItems = (t, activeItems) =>
  activeItems.filter((i) =>
    t === 'Production' ? headOf(i) === 'Production' : headOf(i) !== 'Production'
  );

export const rateF = (m, u) => FLOWU[m] && FLOWU[m][u];

export const lRule = (l, itemsAll) => {
  const it = itemsAll.find((i) => i.id === l.item) || {};
  return l.rule || it.rule || (it.measure === 'potato' && it.pw > 0 ? '#' + it.id : undefined);
};

export const rulesFor = (u, cfg) => {
  if (utab('mass', cfg.units)[u] != null) return cfg.rules;
  const bx = cfg.rules.filter((r) => r.box === u);
  return bx.length ? bx : cfg.rules.filter((r) => r.packet === u);
};

export const ruleFor = (u, rid, cfg) => {
  const c = rulesFor(u, cfg);
  return c.find((r) => r.id === rid) || c.find((r) => r.id === cfg.primary) || c[0] || null;
};

export const packInfo = (u, rid, cfg) => {
  const r = ruleFor(u, rid, cfg);
  if (!r) return null;
  const box = r.box === u;
  return { packets: box ? r.n : 1, kg: r.kg > 0 ? (box ? r.n : 1) * r.kg : null, rule: r };
};

export const convOf = (b, rid, u, cfg) => {
  const r = ruleFor(u, rid, cfg);
  if (!r) return null;
  const pkts = r.kg > 0 ? b / r.kg : null;
  return { rule: r, packet: r.packet, box: r.box, pkts, bx: pkts == null ? null : pkts / r.n };
};

export const convTxt = (c) =>
  c && c.pkts != null
    ? `${fnum(c.pkts)} ${pl(c.packet, c.pkts)} · ${fnum(c.bx)} ${pl(c.box, c.bx)}`
    : '';

export const pcsOf = (it, kg, u, rid, cfg) => {
  const g = itemG(it, cfg);
  if (!(it.pcs > 0 && g && kg > 0)) return null;
  if (it.measure === 'fries') {
    const r = ruleFor(u, rid, cfg);
    if (r && Math.abs(r.kg * 1000 - g) > 0.001) return null;
  }
  return Math.round((kg * 1000) / g * it.pcs);
};

export function toBase(m, q, u, rid, h, cfg) {
  if (rateF(m, u)) {
    if (!(h > 0 && h <= 24)) {
      return { b: null, bu: BASEU[m], ok: false, why: 'enter hours between 0 and 24' };
    }
    return { b: q * rateF(m, u) * h, bu: BASEU[m], ok: true };
  }
  if (m === 'other') return { b: q, bu: u, ok: true };
  const t = utab(MKIND[m], cfg.units);
  if (t[u] != null) return { b: q * t[u], bu: BASEU[m], ok: true };
  if (m === 'potato') {
    if (u === 'Packet' && String(rid)[0] === '#') {
      const it = cfg.itemsAll.find((i) => i.id === rid.slice(1));
      if (it && it.pw > 0) return { b: (q * it.pw) / 1000, bu: 'kg', ok: true };
    }
    const r = cfg.rules.find((x) => x.id === rid);
    if (r && r.kg > 0 && (r.box === u || r.packet === u)) {
      return { b: q * (r.box === u ? r.n : 1) * r.kg, bu: 'kg', ok: true };
    }
  }
  if (m === 'fries') {
    const p = packInfo(u, rid, cfg);
    if (p && p.kg != null) {
      return { b: q * p.kg, bu: 'kg', ok: true, packets: q * p.packets };
    }
    return {
      b: null,
      bu: 'kg',
      ok: false,
      why: p
        ? 'set the packet weight for ' + u + ' in Configuration'
        : 'no packaging rule for ' + u + ' in Configuration',
    };
  }
  return { b: null, bu: BASEU[m], ok: false, why: 'unknown unit' };
}

export const baseTxt = (m, b, u) =>
  m === 'other'
    ? `${fnum(b)} ${u}`
    : m === 'power'
      ? `${fnum(b)} kWh`
      : `${fnum(b)}${m === 'water' ? ' L' : ' kg'}${
          b >= 1000 ? ` (${(b / 1000).toFixed(2)}${m === 'water' ? ' KL' : ' MT'})` : ''
        }`;

export function aggDocs(list, shifts) {
  const A = { potato: {}, water: {}, power: {}, fries: {} };
  const SH = Object.fromEntries(shifts.map((x) => [x.id, {}]));
  const O = {};
  let O_oil = 0;
  let O_prodKg = 0;

  (list || []).forEach((d) => {
    const p = postInfo(d.ts0, shifts);
    const sh = p.shift;
    (d.lines || []).forEach((l) => {
      if (l.b == null) return;
      if (l.item === 'oil' && d.type === 'Consumption') O_oil += l.b;
      if (
        l.measure === 'other' ||
        !['potato', 'water', 'power', 'fries'].includes(l.item)
      ) {
        if (d.type === 'Production' && l.bu === 'kg') {
          O_prodKg += l.b;
          if (!SH[sh]) SH[sh] = {};
          SH[sh]['O_prodKg|Production'] = (SH[sh]['O_prodKg|Production'] || 0) + l.b;
        }
        const u = l.measure === 'other' ? l.u : l.bu;
        const k = `${l.name}|${u}|${d.type}`;
        O[k] = O[k] || { name: l.name, u, type: d.type, sum: 0, n: 0 };
        O[k].sum += l.b;
        O[k].n++;
        return;
      }
      if (!A[l.measure]) return;
      A[l.measure][d.type] = (A[l.measure][d.type] || 0) + l.b;
      if (!SH[sh]) SH[sh] = {};
      const key = `${l.measure}|${d.type}`;
      SH[sh][key] = (SH[sh][key] || 0) + l.b;
    });
  });
  return { A, S: SH, O, O_oil, O_prodKg };
}

export function entSum(list) {
  const m = {};
  (list || []).forEach((e) => {
    const k = e.name + '|' + e.unit;
    const o =
      m[k] ||
      (m[k] = {
        cat: e.cat,
        name: e.name,
        unit: e.unit,
        n: 0,
        sum: 0,
        min: Infinity,
        max: -Infinity,
        last: null,
        lt: -1,
      });
    o.n++;
    o.sum += e.val;
    o.min = Math.min(o.min, e.val);
    o.max = Math.max(o.max, e.val);
    if (e.ts >= o.lt) {
      o.lt = e.ts;
      o.last = e.val;
    }
  });
  return Object.values(m);
}

export function saveCSV(name, rows) {
  const csv = rows
    .map((r) =>
      r
        .map((c) => {
          let s = String(c ?? '');
          if (/^[=+\-@]/.test(s) && Number.isNaN(Number(s))) s = "'" + s;
          return '"' + s.replace(/"/g, '""') + '"';
        })
        .join(',')
    )
    .join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
