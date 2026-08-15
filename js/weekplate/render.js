// --- Pure-ish HTML-building helpers ---
// Each function takes plain data and returns a markup string to be
// dropped into innerHTML by main.js, which wires up the actual event
// listeners afterwards (same split as js/trip-planner/storage.js's
// renderSavedRoutesList).

import { escapeHtml } from './utils.js';
import { aisleLabel } from './deepLinks.js';

const MEAL_TYPE_LABEL = { BREAKFAST: 'Breakfast', LUNCH: 'Lunch', DINNER: 'Dinner' };

export function renderLeftoverRow(leftover) {
  let statusHtml = '';
  if (leftover.status === 'USED') {
    statusHtml = '<span class="leftover-status used">used in your plan</span>';
  } else if (leftover.status === 'UNPLACEABLE') {
    statusHtml = '<span class="leftover-status unplaceable">couldn\'t be placed</span>';
  }
  const reasonHtml = leftover.unplaceableReason
    ? `<p class="leftover-reason">${escapeHtml(leftover.unplaceableReason)}</p>`
    : '';
  return `
    <div class="leftover-row" data-id="${leftover.id}">
      <div>
        <span>${escapeHtml(leftover.rawText)}</span>${statusHtml}
        ${reasonHtml}
      </div>
      <button class="leftover-remove" data-id="${leftover.id}" title="Remove" aria-label="Remove ${escapeHtml(leftover.rawText)}">&times;</button>
    </div>`;
}

export function renderMealCard(slot, swapping, cookDayLabel) {
  const r = slot.recipe;
  const leftoverPill = r.usesLeftovers ? '<span class="pill pill-leftover">🥕 uses your leftovers</span>' : '';

  let batchPill = '';
  let batchNote = '';
  if (slot.batchDays > 1) {
    if (slot.isBatchLeftover) {
      batchPill = `<span class="pill pill-batch">🍱 meal prep — from ${escapeHtml(cookDayLabel)}</span>`;
      batchNote = `<p class="batch-note">Already cooked and shopped for on ${escapeHtml(cookDayLabel)} — just reheat, nothing new to buy for this meal.</p>`;
    } else {
      batchPill = `<span class="pill pill-batch">🍱 cook once, eat for ${slot.batchDays} days</span>`;
    }
  }

  const ingredientsHtml = r.ingredients
    .map((ing) => `<li>${ing.quantity}${ing.unit} ${escapeHtml(ing.name)}${ing.notes ? ` (${escapeHtml(ing.notes)})` : ''}</li>`)
    .join('');
  const stepsHtml = r.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('');

  const swapTitle = slot.batchDays > 1 ? ' title="Swaps every day in this meal-prep batch"' : '';

  return `
    <article class="meal-card${slot.isBatchLeftover ? ' is-batch-leftover' : ''}" data-day="${slot.day}" data-meal-type="${slot.mealType}">
      <div class="meal-card-header">
        <div>
          <span class="meal-type-label">${MEAL_TYPE_LABEL[slot.mealType]}</span>
          <h3>${escapeHtml(r.name)}</h3>
          <p class="desc">${escapeHtml(r.description)}</p>
        </div>
        <button class="btn btn-secondary meal-swap-btn" data-swap-day="${slot.day}" data-swap-meal="${slot.mealType}" ${swapping ? 'disabled' : ''}${swapTitle}>
          ${swapping ? 'Swapping…' : 'Swap'}
        </button>
      </div>
      <div class="meal-pills">
        <span class="pill">${r.prepMinutes + r.cookMinutes} min total</span>
        <span class="pill">${r.servings} servings</span>
        ${r.cuisine ? `<span class="pill">${escapeHtml(r.cuisine)}</span>` : ''}
        <span class="pill">${r.nutritionPerServe.calories} cal/serve</span>
        ${leftoverPill}${batchPill}
      </div>
      ${batchNote}
      <details class="meal-details">
        <summary>Ingredients &amp; method</summary>
        <div class="meal-details-grid">
          <div>
            <h4>Ingredients</h4>
            <ul>${ingredientsHtml}</ul>
            <p class="nutrition-note">${r.nutritionPerServe.protein}g protein · ${r.nutritionPerServe.carbs}g carbs · ${r.nutritionPerServe.fat}g fat per serve</p>
          </div>
          <div>
            <h4>Method</h4>
            <ol>${stepsHtml}</ol>
          </div>
        </div>
      </details>
    </article>`;
}

export function renderUnplaceableBanner(unplaceableLeftovers) {
  if (!unplaceableLeftovers.length) return '';
  const items = unplaceableLeftovers
    .map((l) => `<li><strong>${escapeHtml(l.item)}</strong> — ${escapeHtml(l.reason)}</li>`)
    .join('');
  return `<div class="banner banner-warning"><strong>Couldn't work everything in:</strong><ul>${items}</ul></div>`;
}

export function renderMissingMealTypesBanner(missingMealTypes) {
  if (!missingMealTypes.length) return '';
  const label = missingMealTypes.map((m) => MEAL_TYPE_LABEL[m]).join(', ');
  return `<div class="banner banner-warning">No recipe in our library fit every day for: <strong>${escapeHtml(label)}</strong> given your current preferences (diet/dislikes/time limit) — try relaxing one of them.</div>`;
}

export function renderShoppingItem(item) {
  const checkedClass = item.checked ? ' checked' : '';
  const mixedBadge = item.source === 'MIXED' ? '<span class="pill">recipe + extra</span>' : '';
  const coverageBadge = item.leftoverCoverageNote
    ? `<span class="pill pill-leftover">${escapeHtml(item.leftoverCoverageNote)}</span>`
    : '';
  const packNote = item.packSizeNote ? `<span class="item-note">(${escapeHtml(item.packSizeNote)})</span>` : '';
  const links = Object.entries(item.links)
    .map(([retailer, url]) => `<a class="link-btn" href="${url}" target="_blank" rel="noreferrer">${escapeHtml(retailer)}</a>`)
    .join('');

  return `
    <div class="shopping-item${checkedClass}" data-key="${escapeHtml(item.normalizedName)}::${escapeHtml(item.unit)}">
      <label>
        <input type="checkbox" class="shopping-check" data-name="${escapeHtml(item.normalizedName)}" data-unit="${escapeHtml(item.unit)}" ${item.checked ? 'checked' : ''}>
        <span class="item-label">${item.quantity}${item.unit} ${escapeHtml(item.displayName)}</span>
        ${mixedBadge}${coverageBadge}${packNote}
      </label>
      <div class="item-links">${links}</div>
    </div>`;
}

export function renderAisleBlock(aisle, items) {
  return `
    <div class="aisle-block">
      <h3 class="aisle-heading">${escapeHtml(aisleLabel(aisle))}</h3>
      ${items.map(renderShoppingItem).join('')}
    </div>`;
}

export function renderExtraChip(extra) {
  return `
    <li class="extra-chip" data-id="${extra.id}">
      ${extra.quantity}${extra.unit} ${escapeHtml(extra.name)}
      <button class="extra-remove" data-id="${extra.id}" aria-label="Remove ${escapeHtml(extra.name)}">&times;</button>
    </li>`;
}

export function renderUsualExtraButton(usual) {
  return `<li><button class="usual-extra-btn" data-id="${usual.id}">+ ${escapeHtml(usual.name)}</button></li>`;
}
