export const LINE_MACHINES = [
  'coldstore',
  'packing',
  'iqf',
  'shaker',
  'fryer',
  'dryer',
  'blancher',
  'cutter',
  'scrubber',
  'peeler',
  'washer',
  'hopper',
];

export const UTILITY_MACHINES = [
  'mcc',
  'watertank',
  'boiler',
  'hwsys',
  'chiller',
  'oiltank',
];

/* Verified Siemens S7 PLC tags from plant sensor catalog */
export const PLC_TAG_MAP = {
  Temperature: {
    address: 'TT_05 (%IW104)',
    unit: '°C',
    machine: 'blancher',
    label: 'Steam Line Main Header Temp',
  },
  Pressure: {
    address: 'PT_05 (%IW184)',
    unit: 'bar',
    machine: 'peeler',
    label: 'Steam Line Main Header Pressure',
  },
};

export const INITIAL_LOOPS = [
  {
    key: 'peel',
    nm: 'Steam header pressure',
    tag: 'PT_05 · %IW184',
    unit: 'bar',
    plcKey: 'Pressure',
    min: 0,
    max: 25,
    step: 0.1,
    eq: ['peeler', 'boiler'],
    own: 'peeler',
  },
  {
    key: 'hw',
    nm: 'Steam header temp',
    tag: 'TT_05 · %IW104',
    unit: '°C',
    plcKey: 'Temperature',
    min: 0,
    max: 200,
    step: 0.5,
    eq: ['hwsys', 'boiler', 'blancher'],
    own: 'blancher',
  },
  {
    key: 'fry',
    nm: 'Fryer oil (FF Line)',
    tag: 'TT_07 · %IW108',
    unit: '°C',
    plcKey: null,
    min: 0,
    max: 250,
    step: 0.5,
    eq: ['fryer'],
    own: 'fryer',
  },
  {
    key: 'chw',
    nm: 'Chilled water header',
    tag: 'TT_03 · %IW100',
    unit: '°C',
    plcKey: null,
    min: -10,
    max: 50,
    step: 0.5,
    eq: ['chiller'],
    own: 'chiller',
  },
];

export const DEFAULT_RATES = {
  kwh: 7.6,
  steam: 2100,
  water: 18,
  oil: 120,
  labour: 1750,
};

export const SCOL = {
  run: 0x22c55e,
  stop: 0x8f9bab,
  alarm: 0xf2a600,
  estop: 0xdc2626,
};
