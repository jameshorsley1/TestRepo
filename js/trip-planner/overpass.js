import { fetchWithTimeout } from './utils.js';

// --- Overpass (accommodation, terrain surface, cycle route search — all through the same
// retrying helper, with a mirror fallback if the main instance is slow/down) ---
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

export async function overpassQuery(query, timeoutMs = 15000) {
  let lastErr;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetchWithTimeout(endpoint, { method: 'POST', body: query }, timeoutMs);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}
