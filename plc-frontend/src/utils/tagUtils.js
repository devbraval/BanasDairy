/**
 * Canonical tag key normalizer across React UI, backend DB & Socket.IO.
 * Converts "TT_01", "tt_01", "TT-01" -> "TT_01".
 */
export function canonicalizeTagKey(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export const KNOWN_SECTION_META = {
  steam: {
    key: 'steam',
    label: 'Steam Network & Condensate',
    shortLabel: 'Steam',
    accent: '#e0533d',
    column: 1,
    diagramKey: null,
  },
  hot_water: {
    key: 'hot_water',
    label: 'Hot Water System',
    shortLabel: 'HOT WATER SYSTEM',
    accent: '#f08a24',
    column: 1,
    diagramKey: 'hotwater',
  },
  filtrate_water: {
    key: 'filtrate_water',
    label: 'Filterate Water',
    shortLabel: 'FILTERATE WATER',
    accent: '#20a37a',
    column: 2,
    diagramKey: 'filtrate',
  },
  soft_water: {
    key: 'soft_water',
    label: 'Soft Water System',
    shortLabel: 'SOFT WATER',
    accent: '#1aa3e8',
    column: 2,
    diagramKey: 'softwater',
  },
  compressor_air: {
    key: 'compressor_air',
    label: 'Compressor Air',
    shortLabel: 'COMPRESSOR AIR',
    accent: '#64748b',
    column: 2,
    diagramKey: 'compressor',
  },
  chilled_water: {
    key: 'chilled_water',
    label: 'Chilled Water',
    shortLabel: 'CHILLED WATER',
    accent: '#2f80ed',
    column: 3,
    diagramKey: 'chilled',
  },
  vegetable_oil: {
    key: 'vegetable_oil',
    label: 'Vegitable Oil Pipe',
    shortLabel: 'VEGITABLE OIL PIPE',
    accent: '#e2b012',
    column: 3,
    diagramKey: 'oil',
  },
};

export const EXTRA_ACCENTS = [
  '#0d9488',
  '#6366f1',
  '#ec4899',
  '#10b981',
  '#f59e0b',
  '#3b82f6',
];

export function formatSectionTitle(sectionSlug) {
  if (KNOWN_SECTION_META[sectionSlug]) return KNOWN_SECTION_META[sectionSlug].label;
  return String(sectionSlug || 'Other')
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Resolves a live dynamic reading entry for any canonical/legacy key
 * from live.readings / live.sensors.readings / fallback scaled/values maps.
 */
export function getReadingByCanonicalKey(live, key) {
  const canon = canonicalizeTagKey(key);
  const readings = live?.readings || live?.sensors?.readings || null;
  if (readings && readings[canon]) {
    return readings[canon];
  }
  return null;
}
