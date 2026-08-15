import { escapeHtml, nowForInput, isoFromInput, toDatetimeLocalValue, isToday } from './utils.js';
import {
  genId,
  getBowelEntries, saveBowelEntries,
  getFoodEntries, saveFoodEntries,
  getSettings, saveSettings,
  getKnownFoodNames, getKnownTags,
  URGENCY_OPTIONS, EASE_OPTIONS,
} from './state.js';
import {
  renderBristolPicker, renderBristolGuide, renderBristolCaption, renderToggleChips, renderDatalistOptions,
  renderTimelineItem, renderCorrelationRow,
} from './render.js';
import { computeTagCorrelations } from './correlate.js';

// --- In-memory state, mirrored to localStorage via state.js on every change ---
let bowelEntries = getBowelEntries();
let foodEntries = getFoodEntries();
let settings = getSettings();

// Draft selections for the two forms' custom pickers (Bristol grid,
// urgency/ease toggle chips) — these aren't plain <select>/<input>
// elements, so their current value lives here instead of in the DOM.
let bowelDraft = { bristol: null, urgency: 'MEDIUM', ease: 'NORMAL' };
let bowelEditingId = null;
let foodDraftTags = [];
let foodEditingId = null;

function setStatus(msg) {
  const el = document.getElementById('status');
  el.textContent = msg;
  el.style.display = msg ? 'block' : 'none';
  if (msg) setTimeout(() => { if (el.textContent === msg) setStatus(''); }, 3000);
}

// --- Tabs ---
function setActiveTab(tab) {
  document.querySelectorAll('.tab-btn').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tab));
  document.querySelectorAll('.tab-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `tab-${tab}`));
  if (tab === 'history') renderHistory();
  if (tab === 'insights') renderInsights();
}
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
});

// --- Bowel form: Bristol picker + urgency/ease toggle chips ---
function renderBristolUI() {
  document.getElementById('bristolGrid').innerHTML = renderBristolPicker(bowelDraft.bristol);
  document.getElementById('bristolCaption').textContent = renderBristolCaption(bowelDraft.bristol);
}
document.getElementById('bristolGrid').addEventListener('click', (e) => {
  const btn = e.target.closest('.bristol-btn');
  if (!btn) return;
  bowelDraft.bristol = parseInt(btn.dataset.bristol, 10);
  renderBristolUI();
});

function renderUrgencyUI() {
  document.getElementById('urgencyRow').innerHTML = renderToggleChips(URGENCY_OPTIONS, bowelDraft.urgency, 'urgency');
}
document.getElementById('urgencyRow').addEventListener('click', (e) => {
  const btn = e.target.closest('.toggle-chip');
  if (!btn) return;
  bowelDraft.urgency = btn.dataset.urgency;
  renderUrgencyUI();
});

function renderEaseUI() {
  document.getElementById('easeRow').innerHTML = renderToggleChips(EASE_OPTIONS, bowelDraft.ease, 'ease');
}
document.getElementById('easeRow').addEventListener('click', (e) => {
  const btn = e.target.closest('.toggle-chip');
  if (!btn) return;
  bowelDraft.ease = btn.dataset.ease;
  renderEaseUI();
});

function resetBowelForm() {
  bowelDraft = { bristol: null, urgency: 'MEDIUM', ease: 'NORMAL' };
  bowelEditingId = null;
  document.getElementById('bowelTimestamp').value = nowForInput();
  document.getElementById('bowelPain').value = '';
  document.getElementById('bowelBlood').checked = false;
  document.getElementById('bowelMucus').checked = false;
  document.getElementById('bowelNotes').value = '';
  document.getElementById('bowelFormTitle').textContent = 'Log a bowel movement';
  document.getElementById('bowelSubmitBtn').textContent = 'Add entry';
  document.getElementById('bowelCancelBtn').hidden = true;
  renderBristolUI();
  renderUrgencyUI();
  renderEaseUI();
}

function startEditBowel(id) {
  const entry = bowelEntries.find((b) => b.id === id);
  if (!entry) return;
  bowelEditingId = id;
  bowelDraft = { bristol: entry.bristol, urgency: entry.urgency, ease: entry.ease };
  document.getElementById('bowelTimestamp').value = toDatetimeLocalValue(new Date(entry.timestamp));
  document.getElementById('bowelPain').value = entry.pain ?? '';
  document.getElementById('bowelBlood').checked = entry.blood;
  document.getElementById('bowelMucus').checked = entry.mucus;
  document.getElementById('bowelNotes').value = entry.notes || '';
  document.getElementById('bowelFormTitle').textContent = 'Editing bowel movement entry';
  document.getElementById('bowelSubmitBtn').textContent = 'Save changes';
  document.getElementById('bowelCancelBtn').hidden = false;
  renderBristolUI();
  renderUrgencyUI();
  renderEaseUI();
  setActiveTab('log');
  document.getElementById('bowelForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

document.getElementById('bowelCancelBtn').addEventListener('click', resetBowelForm);

document.getElementById('bowelForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!bowelDraft.bristol) {
    setStatus('Pick a Bristol stool type before saving.');
    return;
  }
  const wasEditing = Boolean(bowelEditingId);
  const painRaw = document.getElementById('bowelPain').value;
  const entry = {
    id: bowelEditingId || genId(),
    timestamp: isoFromInput(document.getElementById('bowelTimestamp').value),
    bristol: bowelDraft.bristol,
    urgency: bowelDraft.urgency,
    ease: bowelDraft.ease,
    pain: painRaw === '' ? null : Math.max(0, Math.min(10, parseInt(painRaw, 10))),
    blood: document.getElementById('bowelBlood').checked,
    mucus: document.getElementById('bowelMucus').checked,
    notes: document.getElementById('bowelNotes').value.trim(),
  };
  bowelEntries = wasEditing ? bowelEntries.map((b) => (b.id === entry.id ? entry : b)) : [...bowelEntries, entry];
  saveBowelEntries(bowelEntries);
  resetBowelForm();
  setStatus(wasEditing ? 'Changes saved.' : 'Bowel movement logged.');
  renderToday();
  renderHistory();
  renderInsights();
});

// --- Food form: tag chip input ---
function renderFoodTagChips() {
  const container = document.getElementById('foodTagsInput');
  container.querySelectorAll('.chip').forEach((el) => el.remove());
  const input = document.getElementById('foodTagDraft');
  foodDraftTags.forEach((tag) => {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.innerHTML = `${escapeHtml(tag)} <button type="button" data-tag="${escapeHtml(tag)}">&times;</button>`;
    container.insertBefore(chip, input);
  });
}

function commitFoodTagDraft() {
  const draft = document.getElementById('foodTagDraft');
  const value = draft.value.trim();
  if (value && !foodDraftTags.includes(value)) {
    foodDraftTags.push(value);
    renderFoodTagChips();
  }
  draft.value = '';
}

document.getElementById('foodTagDraft').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    commitFoodTagDraft();
  }
});
document.getElementById('foodTagDraft').addEventListener('blur', commitFoodTagDraft);
document.getElementById('foodTagsInput').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-tag]');
  if (!btn) return;
  foodDraftTags = foodDraftTags.filter((t) => t !== btn.dataset.tag);
  renderFoodTagChips();
});

function resetFoodForm() {
  foodEditingId = null;
  foodDraftTags = [];
  document.getElementById('foodTimestamp').value = nowForInput();
  document.getElementById('foodName').value = '';
  document.getElementById('foodQuantity').value = '';
  document.getElementById('foodNotes').value = '';
  document.getElementById('foodFormTitle').textContent = 'Log food or drink';
  document.getElementById('foodSubmitBtn').textContent = 'Add entry';
  document.getElementById('foodCancelBtn').hidden = true;
  renderFoodTagChips();
}

function startEditFood(id) {
  const entry = foodEntries.find((f) => f.id === id);
  if (!entry) return;
  foodEditingId = id;
  foodDraftTags = [...(entry.tags || [])];
  document.getElementById('foodTimestamp').value = toDatetimeLocalValue(new Date(entry.timestamp));
  document.getElementById('foodName').value = entry.name;
  document.getElementById('foodQuantity').value = entry.quantity || '';
  document.getElementById('foodNotes').value = entry.notes || '';
  document.getElementById('foodFormTitle').textContent = 'Editing food/drink entry';
  document.getElementById('foodSubmitBtn').textContent = 'Save changes';
  document.getElementById('foodCancelBtn').hidden = false;
  renderFoodTagChips();
  setActiveTab('log');
  document.getElementById('foodForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

document.getElementById('foodCancelBtn').addEventListener('click', resetFoodForm);

document.getElementById('foodForm').addEventListener('submit', (e) => {
  e.preventDefault();
  commitFoodTagDraft(); // catch a tag that was typed but not committed with Enter
  const name = document.getElementById('foodName').value.trim();
  if (!name) {
    setStatus('Enter what you ate or drank before saving.');
    return;
  }
  const wasEditing = Boolean(foodEditingId);
  const entry = {
    id: foodEditingId || genId(),
    timestamp: isoFromInput(document.getElementById('foodTimestamp').value),
    name,
    tags: [...foodDraftTags],
    quantity: document.getElementById('foodQuantity').value.trim(),
    notes: document.getElementById('foodNotes').value.trim(),
  };
  foodEntries = wasEditing ? foodEntries.map((f) => (f.id === entry.id ? entry : f)) : [...foodEntries, entry];
  saveFoodEntries(foodEntries);
  resetFoodForm();
  refreshAutocompleteLists();
  setStatus(wasEditing ? 'Changes saved.' : 'Food/drink logged.');
  renderToday();
  renderHistory();
  renderInsights();
});

// --- Autocomplete + tag filter, derived from current entries ---
function refreshAutocompleteLists() {
  document.getElementById('foodNameOptions').innerHTML = renderDatalistOptions(getKnownFoodNames(foodEntries));
  document.getElementById('foodTagOptions').innerHTML = renderDatalistOptions(getKnownTags(foodEntries));

  const select = document.getElementById('filterTag');
  const current = select.value;
  const tags = getKnownTags(foodEntries);
  select.innerHTML = '<option value="">All tags</option>' + tags.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
  if (tags.includes(current)) select.value = current;
}

// --- Edit/delete, delegated across Today + History lists ---
document.querySelector('main').addEventListener('click', (e) => {
  const editBtn = e.target.closest('.entry-edit');
  if (editBtn) {
    const { id, type } = editBtn.dataset;
    if (type === 'bowel') startEditBowel(id); else startEditFood(id);
    return;
  }
  const delBtn = e.target.closest('.entry-delete');
  if (delBtn) deleteEntry(delBtn.dataset.type, delBtn.dataset.id);
});

function deleteEntry(type, id) {
  const label = type === 'bowel' ? 'this bowel movement entry' : 'this food/drink entry';
  if (!window.confirm(`Delete ${label}? This can't be undone.`)) return;
  if (type === 'bowel') {
    bowelEntries = bowelEntries.filter((b) => b.id !== id);
    saveBowelEntries(bowelEntries);
    if (bowelEditingId === id) resetBowelForm();
  } else {
    foodEntries = foodEntries.filter((f) => f.id !== id);
    saveFoodEntries(foodEntries);
    if (foodEditingId === id) resetFoodForm();
  }
  refreshAutocompleteLists();
  renderToday();
  renderHistory();
  renderInsights();
}

// --- Today summary ---
function renderToday() {
  const items = [
    ...bowelEntries.filter((b) => isToday(b.timestamp)).map((data) => ({ type: 'bowel', data })),
    ...foodEntries.filter((f) => isToday(f.timestamp)).map((data) => ({ type: 'food', data })),
  ].sort((a, b) => new Date(b.data.timestamp) - new Date(a.data.timestamp));

  const el = document.getElementById('todayList');
  el.innerHTML = items.length ? items.map(renderTimelineItem).join('') : '<p class="empty-state">Nothing logged yet today.</p>';
}

// --- History tab ---
function renderHistory() {
  const from = document.getElementById('filterFrom').value;
  const to = document.getElementById('filterTo').value;
  const tag = document.getElementById('filterTag').value;
  const fromMs = from ? new Date(`${from}T00:00:00`).getTime() : -Infinity;
  const toMs = to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity;

  const items = [
    ...bowelEntries.map((data) => ({ type: 'bowel', data })),
    ...foodEntries.map((data) => ({ type: 'food', data })),
  ]
    .filter(({ type, data }) => {
      const t = new Date(data.timestamp).getTime();
      if (t < fromMs || t > toMs) return false;
      if (tag) return type === 'food' && (data.tags || []).includes(tag);
      return true;
    })
    .sort((a, b) => new Date(b.data.timestamp) - new Date(a.data.timestamp));

  const el = document.getElementById('historyList');
  el.innerHTML = items.length ? items.map(renderTimelineItem).join('') : '<p class="empty-state">No entries match these filters yet.</p>';
}

['filterFrom', 'filterTo', 'filterTag'].forEach((id) => document.getElementById(id).addEventListener('change', renderHistory));
document.getElementById('clearFiltersBtn').addEventListener('click', () => {
  document.getElementById('filterFrom').value = '';
  document.getElementById('filterTo').value = '';
  document.getElementById('filterTag').value = '';
  renderHistory();
});

// --- Insights tab ---
document.getElementById('windowHours').addEventListener('change', () => {
  const raw = parseInt(document.getElementById('windowHours').value, 10);
  settings.correlationWindowHours = Number.isFinite(raw) ? Math.max(1, Math.min(168, raw)) : 24;
  saveSettings(settings);
  renderInsights();
});

function renderInsights() {
  document.getElementById('windowHours').value = settings.correlationWindowHours;
  const el = document.getElementById('insightsContent');

  if (!bowelEntries.length || !foodEntries.some((f) => (f.tags || []).length)) {
    el.innerHTML = '<p class="empty-state">Log some bowel movements and tag a few food/drink entries to see correlations here.</p>';
    return;
  }

  const rows = computeTagCorrelations(bowelEntries, foodEntries, settings.correlationWindowHours);
  if (!rows.length) {
    el.innerHTML = `<p class="empty-state">No tag has appeared within ${settings.correlationWindowHours}h of a logged movement yet.</p>`;
    return;
  }

  el.innerHTML = `
    <p class="section-hint">Comparing movements with vs. without each tag present in the look-back window. Bristol 1–2 tends to mean harder/constipated, 3–4 is typically considered ideal, 5–7 looser/more urgent. Small "n" counts aren't statistically meaningful — treat this as a prompt to look closer, not a diagnosis.</p>
    <div class="table-scroll">
      <table class="correlation-table">
        <thead><tr><th>Tag</th><th>n (with)</th><th>Avg Bristol (with)</th><th>Avg Bristol (without)</th><th>Δ</th><th>Avg urgency (with)</th><th>Avg urgency (without)</th></tr></thead>
        <tbody>${rows.map(renderCorrelationRow).join('')}</tbody>
      </table>
    </div>`;
}

// --- Export / import ---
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

function toCsv(bowel, food) {
  const header = ['type', 'timestamp', 'bristol', 'urgency', 'ease', 'pain', 'blood', 'mucus', 'name', 'tags', 'quantity', 'notes'];
  const escapeCsv = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [
    ...bowel.map((b) => ['bowel', b.timestamp, b.bristol, b.urgency, b.ease, b.pain ?? '', b.blood ? 'yes' : 'no', b.mucus ? 'yes' : 'no', '', '', '', b.notes || '']),
    ...food.map((f) => ['food', f.timestamp, '', '', '', '', '', '', f.name, (f.tags || []).join('|'), f.quantity || '', f.notes || '']),
  ].sort((a, b) => new Date(a[1]) - new Date(b[1]));
  return [header, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\n');
}

document.getElementById('exportJsonBtn').addEventListener('click', () => {
  const payload = { exportedAt: new Date().toISOString(), bowelEntries, foodEntries, settings };
  downloadFile('bowel-log-backup.json', JSON.stringify(payload, null, 2), 'application/json');
});

document.getElementById('exportCsvBtn').addEventListener('click', () => {
  downloadFile('bowel-log-export.csv', toCsv(bowelEntries, foodEntries), 'text/csv;charset=utf-8');
});

document.getElementById('importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.bowelEntries) || !Array.isArray(data.foodEntries)) {
      throw new Error("This file doesn't look like a Bowel Log backup.");
    }
    const existingBowelIds = new Set(bowelEntries.map((b) => b.id));
    const existingFoodIds = new Set(foodEntries.map((f) => f.id));
    const newBowel = data.bowelEntries.filter((b) => b && b.id && !existingBowelIds.has(b.id));
    const newFood = data.foodEntries.filter((f) => f && f.id && !existingFoodIds.has(f.id));
    bowelEntries = [...bowelEntries, ...newBowel];
    foodEntries = [...foodEntries, ...newFood];
    saveBowelEntries(bowelEntries);
    saveFoodEntries(foodEntries);
    const total = newBowel.length + newFood.length;
    setStatus(total ? `Imported ${total} new ${total === 1 ? 'entry' : 'entries'} (existing entries left untouched).` : 'Nothing new to import — every entry in that file is already here.');
    refreshAutocompleteLists();
    renderToday();
    renderHistory();
    renderInsights();
  } catch (err) {
    setStatus(`Import failed: ${err.message}`);
  } finally {
    e.target.value = '';
  }
});

// --- Initial render ---
document.getElementById('bristolGuide').innerHTML = renderBristolGuide();
resetBowelForm();
resetFoodForm();
refreshAutocompleteLists();
renderToday();
renderHistory();
renderInsights();
