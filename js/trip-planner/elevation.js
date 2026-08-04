import { haversineKm, fetchWithTimeout } from './utils.js';
import { showHoverMarker, hideHoverMarker } from './map.js';

// --- Elevation (Open-Elevation, downsampled + interpolated back to full route resolution) ---
export async function fetchElevations(coords) {
  const maxSamples = 100;
  const step = Math.max(1, Math.floor(coords.length / maxSamples));
  const sampleIdx = [];
  for (let i = 0; i < coords.length; i += step) sampleIdx.push(i);
  if (sampleIdx[sampleIdx.length - 1] !== coords.length - 1) sampleIdx.push(coords.length - 1);

  const locations = sampleIdx.map((i) => ({ latitude: coords[i][1], longitude: coords[i][0] }));
  const res = await fetchWithTimeout('https://api.open-elevation.com/api/v1/lookup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ locations }),
  }, 10000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const sampleElevations = data.results.map((r) => r.elevation);

  const elevations = new Array(coords.length);
  for (let s = 0; s < sampleIdx.length - 1; s++) {
    const i0 = sampleIdx[s];
    const i1 = sampleIdx[s + 1];
    const e0 = sampleElevations[s];
    const e1 = sampleElevations[s + 1];
    for (let i = i0; i <= i1; i++) {
      const t = i1 === i0 ? 0 : (i - i0) / (i1 - i0);
      elevations[i] = e0 + (e1 - e0) * t;
    }
  }
  return elevations;
}

// cumDist (km), cumAscent/cumDescent (m), cumEffective (km, ~100m climb == +1km, a rough
// Naismith's-rule-style rule of thumb). cumAscent/cumDescent stay 0 if elevations is null.
export function buildElevationProfile(coords, elevations) {
  const cumDist = [0];
  const cumAscent = [0];
  const cumDescent = [0];
  const cumEffective = [0];
  for (let i = 1; i < coords.length; i++) {
    cumDist.push(cumDist[i - 1] + haversineKm(coords[i - 1], coords[i]));
    let ascent = 0;
    let descent = 0;
    if (elevations) {
      const delta = elevations[i] - elevations[i - 1];
      if (delta > 0) ascent = delta;
      else descent = -delta;
    }
    cumAscent.push(cumAscent[i - 1] + ascent);
    cumDescent.push(cumDescent[i - 1] + descent);
    cumEffective.push(cumDist[i] + cumAscent[i] / 100);
  }
  return { cumDist, cumAscent, cumDescent, cumEffective };
}

export function nearestIndexToTarget(cumEffective, startIdx, targetCum) {
  let best = Math.min(startIdx + 1, cumEffective.length - 1);
  let bestDiff = Infinity;
  for (let i = startIdx + 1; i < cumEffective.length; i++) {
    const diff = Math.abs(cumEffective[i] - targetCum);
    if (diff < bestDiff) { bestDiff = diff; best = i; }
  }
  return best;
}

// Route indices whose cumulative effective-distance falls within targetCum +/- toleranceKm,
// downsampled to a manageable count for a single batched Overpass query.
export function pickCandidates(cumEffective, startIdx, targetCum, toleranceKm) {
  const lo = targetCum - toleranceKm;
  const hi = targetCum + toleranceKm;
  const inRange = [];
  for (let i = startIdx + 1; i < cumEffective.length; i++) {
    if (cumEffective[i] >= lo && cumEffective[i] <= hi) inRange.push(i);
  }
  if (inRange.length === 0) return [nearestIndexToTarget(cumEffective, startIdx, targetCum)];
  const maxCandidates = 8;
  if (inRange.length <= maxCandidates) return inRange;
  const step = inRange.length / maxCandidates;
  const sampled = [];
  for (let k = 0; k < maxCandidates; k++) sampled.push(inRange[Math.floor(k * step)]);
  return Array.from(new Set(sampled));
}

export function pickBestCandidate(candidateIdxs, coords, accommodations, cumEffective, targetCum, radiusKm) {
  let best = null;
  for (const idx of candidateIdxs) {
    const [lon, lat] = coords[idx];
    const nearby = accommodations
      .map((a) => ({ ...a, distanceKm: haversineKm([lon, lat], [a.lon, a.lat]) }))
      .filter((a) => a.distanceKm <= radiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);
    if (nearby.length === 0) continue;
    const deviation = Math.abs(cumEffective[idx] - targetCum);
    if (!best || deviation < best.deviation) {
      best = { idx, deviation, stays: nearby.slice(0, 6) };
    }
  }
  return best;
}

export function buildElevationSvg(elevations, cumDist, startIdx, endIdx) {
  const w = 280, h = 56, pad = 4;
  const distStart = cumDist[startIdx];
  const distEnd = cumDist[endIdx];
  const distSpan = Math.max(distEnd - distStart, 0.001);
  const slice = elevations.slice(startIdx, endIdx + 1);
  const minE = Math.min(...slice);
  const maxE = Math.max(...slice);
  const elevSpan = Math.max(maxE - minE, 1);
  const points = [];
  for (let i = startIdx; i <= endIdx; i++) {
    const x = pad + ((cumDist[i] - distStart) / distSpan) * (w - 2 * pad);
    const y = h - pad - ((elevations[i] - minE) / elevSpan) * (h - 2 * pad);
    points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return `<svg viewBox="0 0 ${w} ${h}" class="elev-chart" preserveAspectRatio="none">
    <polyline points="${points.join(' ')}" fill="none" stroke="#2563eb" stroke-width="1.6" />
  </svg>`;
}

// --- Full-route elevation profile, docked under the map ---
export function renderFullElevationProfile(profile, elevations, days, coords) {
  const container = document.getElementById('elevationBar');
  if (!elevations) {
    container.innerHTML = '<div class="elev-empty muted">Elevation data unavailable for this route.</div>';
    return;
  }
  const w = 1200, h = 130, leftPad = 34, rightPad = 10, topPad = 16, bottomPad = 16;
  const totalDist = profile.cumDist[profile.cumDist.length - 1] || 1;
  const minE = Math.min(...elevations);
  const maxE = Math.max(...elevations);
  const elevSpan = Math.max(maxE - minE, 1);

  const xAt = (i) => leftPad + (profile.cumDist[i] / totalDist) * (w - leftPad - rightPad);
  const yAt = (e) => h - bottomPad - ((e - minE) / elevSpan) * (h - topPad - bottomPad);

  const points = elevations.map((e, i) => `${xAt(i).toFixed(1)},${yAt(e).toFixed(1)}`).join(' ');
  const areaPoints = `${leftPad.toFixed(1)},${(h - bottomPad).toFixed(1)} ${points} ${(w - rightPad).toFixed(1)},${(h - bottomPad).toFixed(1)}`;

  const dayLines = days.map((day) => {
    const x = xAt(day.endIdx).toFixed(1);
    return `<line x1="${x}" y1="${topPad}" x2="${x}" y2="${h - bottomPad}" stroke="#94a3b8" stroke-dasharray="3,3" />
      <text x="${x}" y="${topPad - 4}" font-size="10" fill="#475569" text-anchor="middle">D${day.index}</text>`;
  }).join('');

  container.innerHTML = `
    <svg id="elevationSvg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
      <polyline points="${areaPoints}" fill="#dbeafe" stroke="none" />
      <polyline points="${points}" fill="none" stroke="#2563eb" stroke-width="1.5" />
      ${dayLines}
      <text x="4" y="${topPad + 4}" font-size="10" fill="#64748b">${Math.round(maxE)}m</text>
      <text x="4" y="${h - bottomPad}" font-size="10" fill="#64748b">${Math.round(minE)}m</text>
    </svg>
  `;

  const svgEl = document.getElementById('elevationSvg');
  svgEl.addEventListener('mousemove', (e) => {
    const rect = svgEl.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const idx = Math.round(frac * (coords.length - 1));
    showHoverMarker(coords[idx]);
  });
  svgEl.addEventListener('mouseleave', hideHoverMarker);
}
