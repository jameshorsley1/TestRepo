export function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

// --- Timestamp helpers ---
// Entries are stored as ISO strings (UTC) so they sort/compare cleanly,
// but <input type="datetime-local"> needs "YYYY-MM-DDTHH:mm" in the
// user's *local* time, with no timezone suffix. These two convert
// between the two representations.

function pad(n) {
  return String(n).padStart(2, '0');
}

export function toDatetimeLocalValue(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function nowForInput() {
  return toDatetimeLocalValue(new Date());
}

export function isoFromInput(value) {
  // `new Date('YYYY-MM-DDTHH:mm')` (no zone suffix) is parsed as local
  // time by every browser, which is exactly what the datetime-local
  // input gave us — .toISOString() then converts it to a stable UTC
  // string for storage.
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

export function formatTimestamp(iso) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function isToday(iso) {
  const d = new Date(iso);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}
