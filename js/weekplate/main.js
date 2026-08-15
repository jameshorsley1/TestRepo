import { escapeHtml } from './utils.js';
import {
  getPreferences, savePreferences,
  getLeftovers, saveLeftovers,
  getPlan, savePlan,
  getExtras, saveExtras,
  getUsualExtras, saveUsualExtras,
  getCheckedItems, saveCheckedItems,
  genId,
} from './state.js';
import { parseLeftoverText } from './leftoverParse.js';
import { generateWeekPlan, swapSlot, computeUnplaceableReasons, nextMondayIso } from './generator.js';
import { consolidate } from './consolidate.js';
import { groupByAisle, aisleLabel, retailerSearchUrl, toPlainText, toCsv, toRetailerPasteFormat } from './deepLinks.js';
import {
  renderLeftoverRow, renderMealCard, renderUnplaceableBanner, renderMissingMealTypesBanner,
  renderAisleBlock, renderExtraChip, renderUsualExtraButton,
} from './render.js';

const DIET_OPTIONS = [
  { value: 'VEGETARIAN', label: 'Vegetarian' },
  { value: 'VEGAN', label: 'Vegan' },
  { value: 'GLUTEN_FREE', label: 'Gluten-free' },
  { value: 'DAIRY_FREE', label: 'Dairy-free' },
  { value: 'NUT_FREE', label: 'Nut allergy' },
  { value: 'HALAL', label: 'Halal' },
  { value: 'KOSHER', label: 'Kosher' },
  { value: 'LOW_CARB', label: 'Low-carb' },
  { value: 'PESCATARIAN', label: 'Pescatarian' },
];

const AISLE_OPTIONS = ['PRODUCE', 'MEAT_SEAFOOD', 'DAIRY_EGGS', 'BAKERY', 'PANTRY', 'FROZEN', 'DRINKS', 'HOUSEHOLD', 'OTHER'];
const MEAL_TYPE_ORDER = ['BREAKFAST', 'LUNCH', 'DINNER'];

// --- In-memory state, mirrored to localStorage via state.js on every change ---
let prefs = getPreferences();
let leftovers = getLeftovers();
let plan = getPlan();
let extras = getExtras();
let usualExtras = getUsualExtras();
let checkedItems = getCheckedItems();

function setStatus(msg) {
  const el = document.getElementById('status');
  el.textContent = msg;
  el.style.display = msg ? 'block' : 'none';
}

// --- Tabs ---
function setActiveTab(tab) {
  document.querySelectorAll('.tab-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tab));
  document.querySelectorAll('.tab-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `tab-${tab}`));
  if (tab === 'plan') renderPlan();
  if (tab === 'shopping') renderShoppingTab();
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
});

// --- Setup: preferences form ---
function setInputsFromPrefs() {
  document.getElementById('householdSize').value = prefs.householdSize;
  document.getElementById('weeklyBudget').value = prefs.weeklyBudgetAudDollars ?? '';
  document.getElementById('maxMinutesPerMeal').value = prefs.maxMinutesPerMeal;
  document.getElementById('planBreakfast').checked = prefs.planBreakfast;
  document.getElementById('planLunch').checked = prefs.planLunch;
  document.getElementById('planDinner').checked = prefs.planDinner;
  document.getElementById('breakfastBatchDays').value = prefs.breakfastBatchDays;
  document.getElementById('lunchBatchDays').value = prefs.lunchBatchDays;
  document.getElementById('dinnerBatchDays').value = prefs.dinnerBatchDays;
  document.getElementById('breakfastBatchDays').disabled = !prefs.planBreakfast;
  document.getElementById('lunchBatchDays').disabled = !prefs.planLunch;
  document.getElementById('dinnerBatchDays').disabled = !prefs.planDinner;
  document.getElementById('retailerWoolworths').checked = prefs.preferredRetailers.includes('WOOLWORTHS');
  document.getElementById('retailerColes').checked = prefs.preferredRetailers.includes('COLES');
}

// Keep each meal type's batch-days input enabled only while that meal
// type is actually being planned.
document.getElementById('planBreakfast').addEventListener('change', (e) => {
  document.getElementById('breakfastBatchDays').disabled = !e.target.checked;
});
document.getElementById('planLunch').addEventListener('change', (e) => {
  document.getElementById('lunchBatchDays').disabled = !e.target.checked;
});
document.getElementById('planDinner').addEventListener('change', (e) => {
  document.getElementById('dinnerBatchDays').disabled = !e.target.checked;
});

function renderDietToggles() {
  const row = document.getElementById('dietFlagsRow');
  row.innerHTML = DIET_OPTIONS.map(
    (opt) =>
      `<button type="button" class="toggle-chip${prefs.dietFlags.includes(opt.value) ? ' active' : ''}" data-diet="${opt.value}">${opt.label}</button>`
  ).join('');
  row.querySelectorAll('.toggle-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const value = btn.dataset.diet;
      prefs.dietFlags = prefs.dietFlags.includes(value)
        ? prefs.dietFlags.filter((f) => f !== value)
        : [...prefs.dietFlags, value];
      savePreferences(prefs);
      renderDietToggles();
    });
  });
}

function renderChips(containerId, list) {
  const container = document.getElementById(containerId);
  container.querySelectorAll('.chip').forEach((el) => el.remove());
  const input = container.querySelector('input');
  list.forEach((tag) => {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.innerHTML = `${escapeHtml(tag)} <button type="button" data-tag="${escapeHtml(tag)}">&times;</button>`;
    container.insertBefore(chip, input);
  });
}

function wireChipInput(containerId, draftId, getList, setList) {
  const container = document.getElementById(containerId);
  const draft = document.getElementById(draftId);

  function commit() {
    const value = draft.value.trim();
    if (value && !getList().includes(value)) {
      setList([...getList(), value]);
      renderChips(containerId, getList());
    }
    draft.value = '';
  }

  draft.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commit();
    }
  });
  draft.addEventListener('blur', commit);
  container.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-tag]');
    if (!btn) return;
    setList(getList().filter((t) => t !== btn.dataset.tag));
    renderChips(containerId, getList());
  });
}

wireChipInput('dislikedInput', 'dislikedDraft',
  () => prefs.dislikedIngredients,
  (v) => { prefs.dislikedIngredients = v; savePreferences(prefs); });
wireChipInput('cuisineInput', 'cuisineDraft',
  () => prefs.cuisinePreferences,
  (v) => { prefs.cuisinePreferences = v; savePreferences(prefs); });

function clampBatchDays(value) {
  const n = Math.round(parseFloat(value));
  return Number.isFinite(n) ? Math.max(1, Math.min(7, n)) : 1;
}

function persistPrefsFromInputs() {
  prefs.householdSize = Math.max(1, parseInt(document.getElementById('householdSize').value, 10) || 2);
  const budget = document.getElementById('weeklyBudget').value;
  prefs.weeklyBudgetAudDollars = budget ? parseFloat(budget) : null;
  prefs.maxMinutesPerMeal = Math.max(5, parseInt(document.getElementById('maxMinutesPerMeal').value, 10) || 45);
  prefs.planBreakfast = document.getElementById('planBreakfast').checked;
  prefs.planLunch = document.getElementById('planLunch').checked;
  prefs.planDinner = document.getElementById('planDinner').checked;
  prefs.breakfastBatchDays = clampBatchDays(document.getElementById('breakfastBatchDays').value);
  prefs.lunchBatchDays = clampBatchDays(document.getElementById('lunchBatchDays').value);
  prefs.dinnerBatchDays = clampBatchDays(document.getElementById('dinnerBatchDays').value);
  const retailers = [];
  if (document.getElementById('retailerWoolworths').checked) retailers.push('WOOLWORTHS');
  if (document.getElementById('retailerColes').checked) retailers.push('COLES');
  prefs.preferredRetailers = retailers.length ? retailers : ['WOOLWORTHS', 'COLES'];
  savePreferences(prefs);
}

[
  'householdSize', 'weeklyBudget', 'maxMinutesPerMeal',
  'planBreakfast', 'planLunch', 'planDinner',
  'breakfastBatchDays', 'lunchBatchDays', 'dinnerBatchDays',
  'retailerWoolworths', 'retailerColes',
].forEach((id) => document.getElementById(id).addEventListener('change', persistPrefsFromInputs));

// --- Setup: leftovers ---
function renderLeftoverList() {
  const el = document.getElementById('leftoverList');
  if (!leftovers.length) {
    el.innerHTML = '<p class="leftover-empty">No leftovers added yet.</p>';
    return;
  }
  el.innerHTML = leftovers.map(renderLeftoverRow).join('');
  el.querySelectorAll('.leftover-remove').forEach((btn) => {
    btn.addEventListener('click', () => {
      leftovers = leftovers.filter((l) => l.id !== btn.dataset.id);
      saveLeftovers(leftovers);
      renderLeftoverList();
    });
  });
}

function addLeftover() {
  const draft = document.getElementById('leftoverDraft');
  const text = draft.value.trim();
  if (!text) return;
  const { quantity, unit, name } = parseLeftoverText(text);
  leftovers.push({
    id: genId(),
    rawText: text,
    parsedName: name,
    parsedQuantity: quantity,
    parsedUnit: unit,
    status: 'UNUSED',
    unplaceableReason: null,
  });
  saveLeftovers(leftovers);
  draft.value = '';
  renderLeftoverList();
}

document.getElementById('addLeftoverBtn').addEventListener('click', addLeftover);
document.getElementById('leftoverDraft').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') addLeftover();
});

// --- Generate plan ---
document.getElementById('generateBtn').addEventListener('click', () => {
  persistPrefsFromInputs();
  const btn = document.getElementById('generateBtn');
  btn.disabled = true;
  btn.textContent = 'Generating your week…';

  // Local generation is effectively instant, but a brief timeout keeps the
  // button's disabled/label change visible rather than flashing.
  setTimeout(() => {
    const result = generateWeekPlan(prefs, leftovers);

    leftovers = leftovers.map((l) => {
      if (result.usedLeftoverIds.has(l.id)) {
        return { ...l, status: 'USED', unplaceableReason: null };
      }
      const unplaceable = result.unplaceableLeftovers.find((u) => u.item === l.rawText);
      if (unplaceable) {
        return { ...l, status: 'UNPLACEABLE', unplaceableReason: unplaceable.reason };
      }
      return l;
    });
    saveLeftovers(leftovers);

    plan = {
      weekStartDate: nextMondayIso(),
      slots: result.slots,
      unplaceableLeftovers: result.unplaceableLeftovers,
      missingMealTypes: result.missingMealTypes,
    };
    savePlan(plan);
    checkedItems = new Set();
    saveCheckedItems(checkedItems);

    btn.disabled = false;
    btn.textContent = 'Generate meal plan →';
    renderLeftoverList();
    setActiveTab('plan');
  }, 50);
});

// --- Plan tab ---
function renderPlan() {
  const banners = document.getElementById('planBanners');
  const daysEl = document.getElementById('planDays');

  if (!plan) {
    banners.innerHTML = '';
    daysEl.innerHTML = `<div class="empty-state">You don't have a meal plan yet.<br><button class="btn btn-primary" style="margin-top:0.6rem" data-goto-tab="setup">Set your preferences and generate one →</button></div>`;
    daysEl.querySelector('[data-goto-tab]').addEventListener('click', () => setActiveTab('setup'));
    return;
  }

  banners.innerHTML =
    renderUnplaceableBanner(plan.unplaceableLeftovers) + renderMissingMealTypesBanner(plan.missingMealTypes || []);

  const weekStart = new Date(plan.weekStartDate);
  const slotsByDay = new Map();
  for (const slot of plan.slots) {
    slotsByDay.set(slot.day, [...(slotsByDay.get(slot.day) ?? []), slot]);
  }

  // Weekday label for each batch's cook day (e.g. "Monday"), so a
  // continuation/leftover day's card can say "meal prep — from Monday".
  const cookDayLabelFor = (startDay) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + startDay);
    return date.toLocaleDateString('en-AU', { weekday: 'long' });
  };

  let html = '';
  for (let day = 0; day < 7; day++) {
    const daySlots = (slotsByDay.get(day) ?? []).sort(
      (a, b) => MEAL_TYPE_ORDER.indexOf(a.mealType) - MEAL_TYPE_ORDER.indexOf(b.mealType)
    );
    if (!daySlots.length) continue;
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + day);
    html += `<section>
      <h3 class="day-heading">${date.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'short' })}</h3>
      ${daySlots.map((s) => renderMealCard(s, false, s.isBatchLeftover ? cookDayLabelFor(s.batchStartDay) : null)).join('')}
    </section>`;
  }
  daysEl.innerHTML = html;

  daysEl.querySelectorAll('.meal-swap-btn').forEach((btn) => {
    btn.addEventListener('click', () => onSwap(parseInt(btn.dataset.swapDay, 10), btn.dataset.swapMeal, btn));
  });
}

// Swapping a meal-prepped slot regenerates the WHOLE batch it belongs to
// (every day sharing that batchId) with a fresh recipe, not just the one
// day that was clicked — they're the same cooked dish, so they have to
// change together.
function onSwap(day, mealType, btn) {
  btn.disabled = true;
  btn.textContent = 'Swapping…';

  setTimeout(() => {
    const clickedOldSlot = plan.slots.find((s) => s.day === day && s.mealType === mealType);
    const result = swapSlot(prefs, leftovers, plan.slots, day, mealType);

    if (!result) {
      setStatus("Couldn't find an alternative recipe for this slot with your current preferences.");
      btn.disabled = false;
      btn.textContent = 'Swap';
      return;
    }

    // Free up whatever the old batch used, then mark whatever the new
    // one uses — same "explain what's still unplaced" bookkeeping as a
    // full regenerate.
    const oldBatchSlots = plan.slots.filter((s) => s.batchId === clickedOldSlot.batchId);
    const oldUsedNames = new Set(oldBatchSlots.flatMap((s) => s.recipe.usedLeftoverNames || []));
    for (const name of oldUsedNames) {
      const l = leftovers.find((x) => x.rawText === name);
      if (l) l.status = 'UNUSED';
    }
    const newUsedNames = new Set(result.slots.flatMap((s) => s.recipe.usedLeftoverNames || []));
    for (const name of newUsedNames) {
      const l = leftovers.find((x) => x.rawText === name);
      if (l) {
        l.status = 'USED';
        l.unplaceableReason = null;
      }
    }
    const stillUnused = leftovers.filter((l) => l.status !== 'USED');
    const reasons = computeUnplaceableReasons(prefs, stillUnused);
    for (const l of stillUnused) {
      const match = reasons.find((r) => r.item === l.rawText);
      if (match) {
        l.status = 'UNPLACEABLE';
        l.unplaceableReason = match.reason;
      }
    }
    saveLeftovers(leftovers);

    plan.slots = [...plan.slots.filter((s) => s.batchId !== result.batchId), ...result.slots];
    plan.unplaceableLeftovers = reasons;
    savePlan(plan);

    renderPlan();
  }, 50);
}

// --- Shopping list ---
function buildShoppingListItems() {
  // Only the day a batch is actually cooked contributes ingredients —
  // its continuation/leftover days are eating what was already bought,
  // so counting them again would silently double (or triple+) the order.
  const recipeLines = (plan?.slots ?? [])
    .filter((slot) => !slot.isBatchLeftover)
    .flatMap((slot) =>
      slot.recipe.ingredients.map((ing) => ({
        name: ing.name, quantity: ing.quantity, unit: ing.unit, aisleCategory: ing.aisleCategory, source: 'RECIPE',
      }))
    );
  const extraLines = extras.map((e) => ({
    name: e.name, quantity: e.quantity, unit: e.unit, aisleCategory: e.aisleCategory, source: 'EXTRA',
  }));
  const leftoverLines = leftovers.map((l) => ({ name: l.parsedName || l.rawText, quantity: l.parsedQuantity, unit: l.parsedUnit }));

  const { items, fullyCoveredByLeftovers } = consolidate([...recipeLines, ...extraLines], leftoverLines);
  const retailers = prefs.preferredRetailers.length ? prefs.preferredRetailers : ['WOOLWORTHS', 'COLES'];

  const withExtras = items.map((item) => ({
    ...item,
    checked: checkedItems.has(`${item.normalizedName}::${item.unit}`),
    links: Object.fromEntries(retailers.map((r) => [r === 'WOOLWORTHS' ? 'Woolworths' : 'Coles', retailerSearchUrl(r, item.displayName)])),
  }));

  return { items: withExtras, fullyCoveredByLeftovers };
}

function renderShoppingTab() {
  renderExtrasList();
  renderUsualExtrasList();
  renderShoppingList();
}

function renderShoppingList() {
  const container = document.getElementById('shoppingListContainer');
  const banners = document.getElementById('shoppingBanners');

  if (!plan) {
    banners.innerHTML = '';
    container.innerHTML = `<div class="empty-state">No shopping list yet — generate a meal plan first.<br><button class="btn btn-primary" style="margin-top:0.6rem" data-goto-tab="setup">Go to setup →</button></div>`;
    container.querySelector('[data-goto-tab]').addEventListener('click', () => setActiveTab('setup'));
    return;
  }

  const { items, fullyCoveredByLeftovers } = buildShoppingListItems();

  banners.innerHTML = fullyCoveredByLeftovers.length
    ? `<div class="banner banner-brand"><strong>Already covered by your leftovers, not added to the list:</strong> ${fullyCoveredByLeftovers.map((i) => escapeHtml(i.displayName)).join(', ')}</div>`
    : '';

  const grouped = groupByAisle(items);
  container.innerHTML = grouped.map(([aisle, aisleItems]) => renderAisleBlock(aisle, aisleItems)).join('');

  container.querySelectorAll('.shopping-check').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      const key = `${checkbox.dataset.name}::${checkbox.dataset.unit}`;
      if (checkbox.checked) checkedItems.add(key);
      else checkedItems.delete(key);
      saveCheckedItems(checkedItems);
      checkbox.closest('.shopping-item').classList.toggle('checked', checkbox.checked);
    });
  });
}

function populateAisleSelect() {
  const select = document.getElementById('extraAisle');
  select.innerHTML = AISLE_OPTIONS.map((a) => `<option value="${a}">${aisleLabel(a)}</option>`).join('');
  select.value = 'OTHER';
}

function renderExtrasList() {
  const el = document.getElementById('extrasList');
  el.innerHTML = extras.map(renderExtraChip).join('');
  el.querySelectorAll('.extra-remove').forEach((btn) => {
    btn.addEventListener('click', () => {
      extras = extras.filter((e) => e.id !== btn.dataset.id);
      saveExtras(extras);
      renderExtrasList();
      renderShoppingList();
    });
  });
}

function renderUsualExtrasList() {
  const section = document.getElementById('usualExtrasSection');
  const el = document.getElementById('usualExtrasList');
  if (!usualExtras.length) {
    section.style.display = 'none';
    return;
  }
  section.style.display = '';
  el.innerHTML = usualExtras.map(renderUsualExtraButton).join('');
  el.querySelectorAll('.usual-extra-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const usual = usualExtras.find((u) => u.id === btn.dataset.id);
      if (!usual) return;
      extras.push({
        id: genId(), name: usual.name, quantity: usual.defaultQuantity, unit: usual.defaultUnit, aisleCategory: usual.aisleCategory,
      });
      saveExtras(extras);
      usual.lastUsedAt = new Date().toISOString();
      usualExtras = usualExtras.slice().sort((a, b) => new Date(b.lastUsedAt || 0) - new Date(a.lastUsedAt || 0));
      saveUsualExtras(usualExtras);
      renderExtrasList();
      renderUsualExtrasList();
      renderShoppingList();
    });
  });
}

document.getElementById('addExtraBtn').addEventListener('click', () => {
  const nameInput = document.getElementById('extraName');
  const name = nameInput.value.trim();
  if (!name) return;
  const quantity = parseFloat(document.getElementById('extraQuantity').value) || 1;
  const unit = document.getElementById('extraUnit').value.trim() || 'each';
  const aisleCategory = document.getElementById('extraAisle').value;
  const saveAsUsual = document.getElementById('saveAsUsual').checked;

  extras.push({ id: genId(), name, quantity, unit, aisleCategory });
  saveExtras(extras);

  if (saveAsUsual) {
    const existing = usualExtras.find((u) => u.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      existing.lastUsedAt = new Date().toISOString();
    } else {
      usualExtras.push({ id: genId(), name, defaultQuantity: quantity, defaultUnit: unit, aisleCategory, lastUsedAt: new Date().toISOString() });
    }
    saveUsualExtras(usualExtras);
  }

  nameInput.value = '';
  document.getElementById('extraQuantity').value = '1';
  document.getElementById('extraUnit').value = '';
  document.getElementById('saveAsUsual').checked = false;

  renderExtrasList();
  renderUsualExtrasList();
  renderShoppingList();
});

// --- Export ---
document.getElementById('copyListBtn').addEventListener('click', async () => {
  const { items } = buildShoppingListItems();
  const text = toRetailerPasteFormat(items);
  const btn = document.getElementById('copyListBtn');
  try {
    await navigator.clipboard.writeText(text);
    const original = btn.textContent;
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = original; }, 1500);
  } catch (err) {
    setStatus("Couldn't copy automatically — select and copy the exported text manually.");
  }
});

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

document.getElementById('exportCsvBtn').addEventListener('click', () => {
  const { items } = buildShoppingListItems();
  downloadFile('weekplate-shopping-list.csv', toCsv(items), 'text/csv;charset=utf-8');
});

document.getElementById('exportTxtBtn').addEventListener('click', () => {
  const { items } = buildShoppingListItems();
  downloadFile('weekplate-shopping-list.txt', toPlainText(items), 'text/plain;charset=utf-8');
});

// --- Initial render ---
setInputsFromPrefs();
renderDietToggles();
renderChips('dislikedInput', prefs.dislikedIngredients);
renderChips('cuisineInput', prefs.cuisinePreferences);
renderLeftoverList();
populateAisleSelect();
renderPlan();
renderShoppingTab();
