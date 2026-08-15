// --- Pure-ish HTML-building helpers ---
// Each function takes plain data and returns a markup string to be
// dropped into innerHTML; main.js wires up the actual event listeners
// afterwards (same split as js/weekplate/render.js + main.js).

import { escapeHtml, formatTimestamp } from './utils.js';
import { BRISTOL_TYPES, URGENCY_OPTIONS, EASE_OPTIONS } from './state.js';

const URGENCY_LABEL = Object.fromEntries(URGENCY_OPTIONS.map((o) => [o.value, o.label]));
const EASE_LABEL = Object.fromEntries(EASE_OPTIONS.map((o) => [o.value, o.label]));
const BRISTOL_BY_VALUE = Object.fromEntries(BRISTOL_TYPES.map((t) => [t.value, t]));

// `shape` is trusted, static SVG markup authored in state.js (not user
// input), so it's safe to inline without escaping.
function bristolSvg(shape) {
  return `<svg class="bristol-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shape}</svg>`;
}

export function renderBristolPicker(selected) {
  return BRISTOL_TYPES.map(
    (t) => `
    <button type="button" class="bristol-btn${selected === t.value ? ' active' : ''}" data-bristol="${t.value}" title="${escapeHtml(t.label)}">
      ${bristolSvg(t.icon)}<span class="bristol-num">${t.value}</span>
    </button>`
  ).join('');
}

// Full reference list (icon + number + description) for the collapsed
// "What do these mean?" guide — so someone unfamiliar with the Bristol
// chart can look it up once without it slowing down the quick-tap grid.
export function renderBristolGuide() {
  return BRISTOL_TYPES.map(
    (t) => `
    <div class="bristol-guide-item">
      ${bristolSvg(t.icon)}
      <div><strong>Type ${t.value}</strong> — ${escapeHtml(t.label)}</div>
    </div>`
  ).join('');
}

export function renderBristolCaption(selected) {
  if (!selected) return 'Tap a number to select a stool type.';
  const t = BRISTOL_BY_VALUE[selected];
  return `Type ${t.value} — ${escapeHtml(t.label)}`;
}

export function renderToggleChips(options, selected, dataAttr) {
  return options
    .map(
      (o) =>
        `<button type="button" class="toggle-chip${selected === o.value ? ' active' : ''}" data-${dataAttr}="${o.value}">${escapeHtml(o.label)}</button>`
    )
    .join('');
}

export function renderDatalistOptions(values) {
  return values.map((v) => `<option value="${escapeHtml(v)}"></option>`).join('');
}

function bowelSummaryLine(entry) {
  const t = BRISTOL_BY_VALUE[entry.bristol];
  const flags = [];
  if (entry.pain !== null && entry.pain !== undefined && entry.pain !== '') flags.push(`pain ${entry.pain}/10`);
  if (entry.blood) flags.push('blood');
  if (entry.mucus) flags.push('mucus');
  const flagsHtml = flags.length ? ` · <span class="entry-flag">${flags.map(escapeHtml).join(', ')}</span>` : '';
  return `${t ? `${t.emoji} Type ${t.value}` : 'Type ?'} · ${escapeHtml(URGENCY_LABEL[entry.urgency] ?? '')} urgency · ${escapeHtml(EASE_LABEL[entry.ease] ?? '')}${flagsHtml}`;
}

function foodSummaryLine(entry) {
  const qty = entry.quantity ? `${escapeHtml(entry.quantity)} ` : '';
  const tagsHtml = (entry.tags || []).length
    ? `<span class="entry-tags">${entry.tags.map((t) => `<span class="pill">${escapeHtml(t)}</span>`).join('')}</span>`
    : '';
  return `${qty}${escapeHtml(entry.name)} ${tagsHtml}`;
}

export function renderTimelineItem({ type, data }) {
  const isBowel = type === 'bowel';
  const summary = isBowel ? bowelSummaryLine(data) : foodSummaryLine(data);
  const notes = data.notes ? `<p class="entry-notes">${escapeHtml(data.notes)}</p>` : '';
  return `
    <div class="entry-row entry-${type}" data-id="${data.id}" data-type="${type}">
      <div class="entry-main">
        <span class="entry-badge entry-badge-${type}">${isBowel ? '💩' : '🍽️'}</span>
        <div>
          <p class="entry-time">${formatTimestamp(data.timestamp)}</p>
          <p class="entry-summary">${summary}</p>
          ${notes}
        </div>
      </div>
      <div class="entry-actions">
        <button type="button" class="link-btn entry-edit" data-id="${data.id}" data-type="${type}">Edit</button>
        <button type="button" class="link-btn entry-delete" data-id="${data.id}" data-type="${type}">Delete</button>
      </div>
    </div>`;
}

export function renderCorrelationRow(row) {
  const fmt = (n) => (n === null ? '—' : n.toFixed(1));
  const delta = row.avgBristolWith !== null && row.avgBristolWithout !== null ? row.avgBristolWith - row.avgBristolWithout : null;
  const deltaHtml =
    delta === null
      ? '—'
      : `<span class="${delta > 0 ? 'delta-up' : delta < 0 ? 'delta-down' : ''}">${delta > 0 ? '+' : ''}${delta.toFixed(1)}</span>`;
  return `
    <tr>
      <td>${escapeHtml(row.tag)}</td>
      <td>${row.withCount}</td>
      <td>${fmt(row.avgBristolWith)}</td>
      <td>${fmt(row.avgBristolWithout)}</td>
      <td>${deltaHtml}</td>
      <td>${fmt(row.avgUrgencyWith)}</td>
      <td>${fmt(row.avgUrgencyWithout)}</td>
    </tr>`;
}
