// --- Persistence (localStorage) ---
// Everything lives in this browser only — there's no server, so nothing
// is uploaded anywhere. This is sensitive personal health data: it must
// never be written anywhere other than this browser's local storage
// (no network calls, no analytics). Mirrors the persistence style of
// js/weekplate/state.js (namespaced keys, try/catch around every
// localStorage call so a full/blocked storage never crashes the page).

const KEYS = {
  bowelEntries: 'bowelLogBowelEntries',
  foodEntries: 'bowelLogFoodEntries',
  settings: 'bowelLogSettings',
};

export const DEFAULT_SETTINGS = {
  // How many hours before a bowel movement to look back for food/drink
  // entries when computing the Insights tab's tag correlations.
  correlationWindowHours: 24,
};

export const URGENCY_OPTIONS = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
];

export const EASE_OPTIONS = [
  { value: 'EASY', label: 'Easy' },
  { value: 'NORMAL', label: 'Normal' },
  { value: 'DIFFICULT', label: 'Difficult' },
  { value: 'VERY_DIFFICULT', label: 'Very difficult' },
];

// Numeric stand-in so urgency can be averaged in the Insights tab, same
// idea as Bristol's own 1-7 scale.
export const URGENCY_SCORE = { LOW: 1, MEDIUM: 2, HIGH: 3 };

// Each `icon` is the inner markup of a 24x24 stroke-outline SVG (see
// render.js's renderBristolIcon) sketching that type's actual shape —
// separate lumps, a bumpy log, cracks, a smooth capsule, distinct
// blobs, a ragged blob, or ripples — rather than a color that means
// nothing to someone who's never seen the Bristol chart before. `label`
// is the standard clinical description, shown as a tooltip, in the
// live caption below the picker, and in full in the guide (see
// renderBristolGuide) that a first-time user can expand for reference.
export const BRISTOL_TYPES = [
  {
    value: 1,
    label: 'Separate hard lumps, like nuts (hard to pass)',
    // Three small circles with a visible gap between each — reads as
    // "separate" rather than a connected chain.
    icon: '<circle cx="5" cy="12" r="2.4"/><circle cx="12" cy="12" r="2.4"/><circle cx="19" cy="12" r="2.4"/>',
  },
  {
    value: 2,
    label: 'Sausage-shaped but lumpy',
    // Overlapping circles fused into one continuous strand — connected
    // (unlike Type 1) but visibly bumpy (unlike Type 4's plain capsule).
    icon: '<circle cx="4.5" cy="12" r="3.3"/><circle cx="9.5" cy="12" r="3.3"/><circle cx="14.5" cy="12" r="3.3"/><circle cx="19.5" cy="12" r="3.3"/>',
  },
  {
    value: 3,
    label: 'Like a sausage but with cracks on its surface',
    icon: '<rect x="3" y="9" width="18" height="6.5" rx="3.25"/><path d="M9,9 L8,13.5"/><path d="M15,9 L16,13.5"/>',
  },
  {
    value: 4,
    label: 'Like a sausage or snake, smooth and soft (easiest to pass)',
    icon: '<rect x="3" y="9" width="18" height="6.5" rx="3.25"/>',
  },
  {
    value: 5,
    label: 'Soft blobs with clear-cut edges',
    // Two same-size blobs with a clear gap between them, unlike Type 2's
    // fused chain.
    icon: '<ellipse cx="6.5" cy="12" rx="3.3" ry="2.8"/><ellipse cx="17.5" cy="12" rx="3.3" ry="2.8"/>',
  },
  {
    value: 6,
    label: 'Fluffy, mushy pieces with ragged edges',
    // Straight, irregular zigzag edges (not smooth curves) so it reads
    // as ragged rather than another plain blob.
    icon: '<path d="M4,11 L6,8 L9,9.5 L11,7 L14,8.5 L17,7 L19.5,10 L20,13 L17.5,15 L15,13.5 L13,16 L10,14.5 L7,16 L4.5,13 Z"/>',
  },
  {
    value: 7,
    label: 'Watery, no solid pieces (entirely liquid)',
    icon: '<path d="M3,9 Q6,6 9,9 T15,9 T21,9"/><path d="M3,13 Q6,10 9,13 T15,13 T21,13"/><path d="M3,17 Q6,14 9,17 T15,17 T21,17"/>',
  },
];

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (err) {
    console.warn(`Could not read ${key} from localStorage:`, err.message);
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`Could not save ${key} to localStorage:`, err.message);
  }
}

export function genId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getBowelEntries() {
  return readJson(KEYS.bowelEntries, []);
}
export function saveBowelEntries(entries) {
  writeJson(KEYS.bowelEntries, entries);
}

export function getFoodEntries() {
  return readJson(KEYS.foodEntries, []);
}
export function saveFoodEntries(entries) {
  writeJson(KEYS.foodEntries, entries);
}

export function getSettings() {
  return { ...DEFAULT_SETTINGS, ...readJson(KEYS.settings, {}) };
}
export function saveSettings(settings) {
  writeJson(KEYS.settings, settings);
}

// --- Autocomplete sources, derived live from existing entries rather ---
// --- than kept in a separate store, so they never drift out of sync   ---
// --- with what's actually been logged (deleting the last "kombucha"  ---
// --- entry naturally drops it from suggestions too).                 ---
export function getKnownFoodNames(foodEntries) {
  return [...new Set(foodEntries.map((f) => f.name).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
export function getKnownTags(foodEntries) {
  return [...new Set(foodEntries.flatMap((f) => f.tags || []))].sort((a, b) => a.localeCompare(b));
}
