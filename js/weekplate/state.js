// --- Persistence (localStorage) ---
// Everything lives in this browser only — there's no server, so nothing
// is uploaded anywhere. Mirrors the persistence style of
// js/trip-planner/storage.js (namespaced keys, try/catch around every
// localStorage call so a full/blocked storage never crashes the page).

const KEYS = {
  preferences: 'weekplatePreferences',
  leftovers: 'weekplateLeftovers',
  plan: 'weekplatePlan',
  extras: 'weekplateExtras',
  usualExtras: 'weekplateUsualExtras',
  checkedItems: 'weekplateCheckedItems',
};

export const DEFAULT_PREFERENCES = {
  householdSize: 2,
  dietFlags: [],
  dislikedIngredients: [],
  cuisinePreferences: [],
  weeklyBudgetAudDollars: null,
  maxMinutesPerMeal: 45,
  planBreakfast: false,
  planLunch: false,
  planDinner: true,
  // Meal-prep / batch cooking: 1 = cook fresh every time; N = cook once
  // and eat leftovers for that many consecutive days. See generator.js.
  breakfastBatchDays: 1,
  lunchBatchDays: 3,
  dinnerBatchDays: 2,
  preferredRetailers: ['WOOLWORTHS', 'COLES'],
};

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

export function getPreferences() {
  return { ...DEFAULT_PREFERENCES, ...readJson(KEYS.preferences, {}) };
}
export function savePreferences(prefs) {
  writeJson(KEYS.preferences, prefs);
}

export function getLeftovers() {
  return readJson(KEYS.leftovers, []);
}
export function saveLeftovers(leftovers) {
  writeJson(KEYS.leftovers, leftovers);
}

export function getPlan() {
  return readJson(KEYS.plan, null);
}
export function savePlan(plan) {
  writeJson(KEYS.plan, plan);
}

export function getExtras() {
  return readJson(KEYS.extras, []);
}
export function saveExtras(extras) {
  writeJson(KEYS.extras, extras);
}

export function getUsualExtras() {
  return readJson(KEYS.usualExtras, []);
}
export function saveUsualExtras(usualExtras) {
  writeJson(KEYS.usualExtras, usualExtras);
}

export function getCheckedItems() {
  return new Set(readJson(KEYS.checkedItems, []));
}
export function saveCheckedItems(checkedSet) {
  writeJson(KEYS.checkedItems, [...checkedSet]);
}
