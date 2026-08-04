import { state } from './state.js';
import { escapeHtml, fetchWithTimeout, formatDuration, formatTime, geocode } from './utils.js';

// --- Transit legs to/from the route ends (Transitous — free public Motis instance) ---
async function fetchTransitPlan(fromCoord, toCoord) {
  const url = `https://api.transitous.org/api/v1/plan?fromPlace=${fromCoord[1]},${fromCoord[0]}&toPlace=${toCoord[1]},${toCoord[0]}&numItineraries=3`;
  const res = await fetchWithTimeout(url, {}, 15000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return data.itineraries || [];
}

function renderItineraryDetail(itinerary) {
  return itinerary.legs.map((leg) => {
    let bikeChip = '';
    if (leg.mode !== 'WALK') {
      if (leg.bikesAllowed === true) bikeChip = '<span class="bike-chip ok">Bikes OK</span>';
      else if (leg.bikesAllowed === false) bikeChip = '<span class="bike-chip no">No bikes</span>';
      else bikeChip = '<span class="bike-chip unknown">Bikes unknown</span>';
    }
    return `<div class="leg-detail">
      <span class="leg-chip">${escapeHtml(leg.mode)}${leg.routeShortName ? ' ' + escapeHtml(leg.routeShortName) : ''}</span>
      ${leg.routeLongName ? `<span class="leg-route-name">${escapeHtml(leg.routeLongName)}</span>` : ''}
      ${bikeChip}
      <div class="leg-stops">${escapeHtml(leg.from.name)} (${formatTime(leg.startTime)}) &rarr; ${escapeHtml(leg.to.name)} (${formatTime(leg.endTime)})</div>
    </div>`;
  }).join('');
}

function mountItineraryList(containerEl, title, itineraries) {
  const block = document.createElement('div');
  block.className = 'transit-leg-block';
  if (!itineraries.length) {
    block.innerHTML = `<strong>${escapeHtml(title)}</strong><div class="muted">No public transit route found — coverage may be thin near this point.</div>`;
    containerEl.appendChild(block);
    return;
  }
  const heading = document.createElement('strong');
  heading.textContent = title;
  const list = document.createElement('div');
  list.className = 'itin-list';
  const detail = document.createElement('div');
  detail.className = 'itin-detail';

  itineraries.slice(0, 3).forEach((it, i) => {
    const row = document.createElement('div');
    row.className = 'itin-row';
    const modes = it.legs.filter((l) => l.mode !== 'WALK').map((l) => l.mode).join(', ') || 'Walk only';
    row.innerHTML = `<span>${formatDuration(it.duration)} &middot; ${it.transfers} transfer${it.transfers === 1 ? '' : 's'}</span><span class="itin-modes">${escapeHtml(modes)}</span>`;
    row.addEventListener('click', () => {
      list.querySelectorAll('.itin-row').forEach((r) => r.classList.remove('active'));
      row.classList.add('active');
      detail.innerHTML = renderItineraryDetail(it);
    });
    list.appendChild(row);
    if (i === 0) {
      row.classList.add('active');
      detail.innerHTML = renderItineraryDetail(it);
    }
  });

  block.appendChild(heading);
  block.appendChild(list);
  block.appendChild(detail);
  containerEl.appendChild(block);
}

document.getElementById('transitBtn').addEventListener('click', async () => {
  const resultsEl = document.getElementById('transitResults');
  if (!state.locked || !state.routeCoords || !state.routeCoords.length) {
    resultsEl.innerHTML = '<div class="muted">Plan a trip first.</div>';
    return;
  }
  const place = document.getElementById('homeLocation').value.trim();
  if (!place) {
    resultsEl.innerHTML = '<div class="muted">Enter a starting place first.</div>';
    return;
  }
  resultsEl.innerHTML = '<div class="muted">Looking up transit&hellip;</div>';
  try {
    const matches = await geocode(place);
    if (!matches.length) {
      resultsEl.innerHTML = '<div class="muted">Could not find that place.</div>';
      return;
    }
    const homeCoord = [parseFloat(matches[0].lon), parseFloat(matches[0].lat)];
    const start = state.routeCoords[0];
    const end = state.routeCoords[state.routeCoords.length - 1];

    const [outboundItins, inboundItins] = await Promise.all([
      fetchTransitPlan(homeCoord, start).catch(() => []),
      fetchTransitPlan(end, homeCoord).catch(() => []),
    ]);

    resultsEl.innerHTML = '';
    mountItineraryList(resultsEl, 'To the trailhead', outboundItins);
    mountItineraryList(resultsEl, 'Home from the finish', inboundItins);
  } catch (err) {
    resultsEl.innerHTML = `<div class="muted">Transit lookup failed: ${escapeHtml(err.message)}</div>`;
  }
});
