// --- Correlation logic (pure functions, no DOM) ---
// For each logged bowel movement, look back `windowHours` from its
// timestamp and collect the tags of any food/drink entries that fall in
// that window. Group movements by "did this tag appear in its window"
// and compare average Bristol/urgency between the two groups. A food
// entry can land in more than one movement's window if movements are
// close together — that's expected, not a bug.

import { URGENCY_SCORE } from './state.js';

function average(values) {
  const clean = values.filter((v) => v !== null && v !== undefined && !Number.isNaN(v));
  if (!clean.length) return null;
  return clean.reduce((a, b) => a + b, 0) / clean.length;
}

export function tagsInWindowFor(bowelEntry, foodEntries, windowHours) {
  const windowMs = windowHours * 3_600_000;
  const bowelTime = new Date(bowelEntry.timestamp).getTime();
  const windowStart = bowelTime - windowMs;
  const tags = new Set();
  for (const food of foodEntries) {
    const foodTime = new Date(food.timestamp).getTime();
    if (foodTime >= windowStart && foodTime <= bowelTime) {
      (food.tags || []).forEach((t) => tags.add(t));
    }
  }
  return tags;
}

export function computeTagCorrelations(bowelEntries, foodEntries, windowHours) {
  const allTags = [...new Set(foodEntries.flatMap((f) => f.tags || []))];
  if (!allTags.length || !bowelEntries.length) return [];

  const windowTagsByBowelId = new Map(
    bowelEntries.map((b) => [b.id, tagsInWindowFor(b, foodEntries, windowHours)])
  );

  const rows = [];
  for (const tag of allTags) {
    const withEntries = bowelEntries.filter((b) => windowTagsByBowelId.get(b.id).has(tag));
    const withoutEntries = bowelEntries.filter((b) => !windowTagsByBowelId.get(b.id).has(tag));
    // A tag that was only ever logged after the last movement (or never
    // fell inside any movement's window) has nothing to correlate yet.
    if (!withEntries.length) continue;

    rows.push({
      tag,
      withCount: withEntries.length,
      withoutCount: withoutEntries.length,
      avgBristolWith: average(withEntries.map((b) => b.bristol)),
      avgBristolWithout: average(withoutEntries.map((b) => b.bristol)),
      avgUrgencyWith: average(withEntries.map((b) => URGENCY_SCORE[b.urgency])),
      avgUrgencyWithout: average(withoutEntries.map((b) => URGENCY_SCORE[b.urgency])),
    });
  }

  rows.sort((a, b) => b.withCount - a.withCount);
  return rows;
}
