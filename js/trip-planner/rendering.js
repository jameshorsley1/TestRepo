import { state } from './state.js';
import { escapeHtml, setStatus } from './utils.js';
import { map, addWaypointMarker, findInsertIndex, clearDayMarkers, clearStayMarkers } from './map.js';
import { buildElevationSvg } from './elevation.js';
import { handleWaypointsChanged } from './planning.js';

export function renderTripSummary(profile, elevations) {
  const textEl = document.getElementById('tripSummaryText');
  const totalDist = profile.cumDist[profile.cumDist.length - 1];
  if (elevations) {
    const totalAscent = profile.cumAscent[profile.cumAscent.length - 1];
    const totalDescent = profile.cumDescent[profile.cumDescent.length - 1];
    textEl.innerHTML = `<strong>${totalDist.toFixed(1)} km total</strong> &middot; +${Math.round(totalAscent)} m / -${Math.round(totalDescent)} m elevation`;
  } else {
    textEl.innerHTML = `<strong>${totalDist.toFixed(1)} km total</strong> &middot; elevation data unavailable`;
  }
  document.getElementById('tripSummary').style.display = 'flex';
}

export function renderAllDayCards(days, elevations, profile) {
  clearDayMarkers();
  clearStayMarkers();
  const container = document.getElementById('days');
  container.innerHTML = '';
  days.forEach((day) => renderDayCard(day, elevations, profile));
}

export function renderDayCard(day, elevations, profile) {
  const container = document.getElementById('days');
  const ascentText = day.ascentM !== null ? ` &middot; +${Math.round(day.ascentM)} m` : '';
  const descentText = day.descentM !== null ? ` / -${Math.round(day.descentM)} m` : '';
  const terrainLabel = day.terrain ? day.terrain.label : 'Unknown';
  const terrainBadge = `<span class="terrain-badge ${terrainLabel.toLowerCase()}">${terrainLabel}</span>`;
  const adjustedBadge = day.adjusted ? '<span class="adjusted-badge">moved for nearby stay</span>' : '';

  const card = document.createElement('div');
  card.className = 'day-card';
  card.innerHTML = `
    <h3>Day ${day.index}${terrainBadge}${adjustedBadge}</h3>
    <div class="dist">${day.distanceKm.toFixed(1)} km${ascentText}${descentText}</div>
    ${elevations ? buildElevationSvg(elevations, profile.cumDist, day.startIdx, day.endIdx) : ''}
    <div class="stays"></div>
  `;
  container.appendChild(card);

  const staysEl = card.querySelector('.stays');
  if (!day.checked) {
    staysEl.className = 'stays muted';
    staysEl.textContent = 'Accommodation not checked yet — use the "Check accommodation" button above.';
  } else if (day.stays.length === 0) {
    staysEl.className = 'stays muted';
    staysEl.textContent = 'No mapped accommodation found nearby.';
  } else {
    staysEl.className = 'stays';
    staysEl.innerHTML = day.stays
      .map((s) => `<div class="stay" data-id="${s.id}">
        <span class="stay-info">${escapeHtml(s.name)}<br><span class="type">${escapeHtml(s.type)}</span> <span class="km">${s.distanceKm.toFixed(1)} km</span></span>
        <button class="stay-select" data-id="${s.id}">Add to route</button>
      </div>`)
      .join('');
    staysEl.querySelectorAll('.stay-select').forEach((btn) => {
      btn.addEventListener('click', () => selectStay(day, btn.dataset.id));
    });
  }

  const el = document.createElement('div');
  el.className = 'day-marker';
  el.textContent = day.index;
  const marker = new maplibregl.Marker({ element: el })
    .setLngLat(day.endCoord)
    .setPopup(new maplibregl.Popup({ offset: 16 }).setText(
      `Day ${day.index} — ${day.distanceKm.toFixed(1)} km${day.ascentM !== null ? `, +${Math.round(day.ascentM)}m/-${Math.round(day.descentM)}m` : ''} (${terrainLabel.toLowerCase()})`
    ))
    .addTo(map);
  state.dayMarkers.push(marker);

  day.stays.forEach((s) => {
    const stayEl = document.createElement('div');
    stayEl.className = 'stay-marker';
    const stayMarker = new maplibregl.Marker({ element: stayEl })
      .setLngLat([s.lon, s.lat])
      .setPopup(new maplibregl.Popup({ offset: 10 }).setText(`${s.name} (${s.type}) — Day ${day.index}`))
      .addTo(map);
    state.stayMarkers.push({ marker: stayMarker, el: stayEl, dayIndex: day.index, stayId: String(s.id) });
  });
}

// Inserts the chosen stay into the actual route as a waypoint (so the trip reroutes to
// pass through it) and replans. Only meaningful for routes built by clicking/searching
// points — GPX imports and loaded preset routes have no editable waypoint chain.
export function selectStay(day, stayId) {
  const stay = day.stays.find((s) => String(s.id) === stayId);
  if (!stay) return;
  if (state.routeSource !== 'clicks') {
    setStatus('Adding a stay to the route only works for routes built by clicking/searching points — GPX or loaded routes can\'t be edited this way.');
    return;
  }
  const lonlat = [stay.lon, stay.lat];
  const insertIdx = state.waypoints.length >= 2 ? findInsertIndex(state.waypoints, lonlat) : state.waypoints.length;
  state.waypoints.splice(insertIdx, 0, lonlat);
  state.waypointLabels.splice(insertIdx, 0, stay.name);
  state.waypointMarkers.splice(insertIdx, 0, addWaypointMarker(lonlat));
  setStatus(`Added "${stay.name}" to the route — replanning…`);
  handleWaypointsChanged();
}
