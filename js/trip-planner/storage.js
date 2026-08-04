import { state } from './state.js';
import { haversineKm, escapeHtml, setStatus } from './utils.js';
import { fitToCoords } from './map.js';
import { resetAll, finalizeAndRenderPlan } from './planning.js';
import { renderWaypointList } from './waypoints.js';

// --- Persistence (localStorage) ---
const SAVE_KEY = 'tripPlannerSave';

export function savePlan(targetKm) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      mode: document.getElementById('mode').value,
      dailyDistance: targetKm,
      routeCoords: state.routeCoords,
      routeSource: state.routeSource,
      savedAt: new Date().toISOString(),
    }));
  } catch (err) {
    console.warn('Could not save plan to localStorage:', err.message);
  }
}

export function loadSavedPlan() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

export function hideRestoreBanner() {
  const el = document.getElementById('restoreBanner');
  el.style.display = 'none';
  el.innerHTML = '';
}

export function showRestoreBanner(saved) {
  const el = document.getElementById('restoreBanner');
  const when = new Date(saved.savedAt).toLocaleString();
  el.innerHTML = `
    <span>Saved trip from ${escapeHtml(when)} (${saved.routeCoords.length} pts)</span>
    <button id="restoreBtn">Restore</button>
    <button id="dismissRestoreBtn" class="secondary">Dismiss</button>
  `;
  el.style.display = 'flex';
  document.getElementById('restoreBtn').addEventListener('click', async () => {
    resetAll();
    state.routeCoords = saved.routeCoords;
    state.routeSource = saved.routeSource;
    document.getElementById('mode').value = saved.mode;
    document.getElementById('dailyDistance').value = saved.dailyDistance;
    fitToCoords(state.routeCoords);
    hideRestoreBanner();
    await finalizeAndRenderPlan();
  });
  document.getElementById('dismissRestoreBtn').addEventListener('click', hideRestoreBanner);
}

// --- Named saved routes (separate from the auto-saved "last session" above) ---
const NAMED_ROUTES_KEY = 'tripPlannerSavedRoutes';

export function loadNamedRoutes() {
  try {
    const raw = localStorage.getItem(NAMED_ROUTES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (err) {
    return [];
  }
}

export function routeDistanceKm(coords) {
  let d = 0;
  for (let i = 1; i < coords.length; i++) d += haversineKm(coords[i - 1], coords[i]);
  return d;
}

export function saveNamedRoute(name) {
  const routes = loadNamedRoutes();
  routes.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    mode: document.getElementById('mode').value,
    dailyDistance: parseFloat(document.getElementById('dailyDistance').value) || 20,
    dayFlex: parseFloat(document.getElementById('dayFlex').value) || 0,
    stayRadius: parseFloat(document.getElementById('stayRadius').value) || 2,
    routeCoords: state.routeCoords,
    savedAt: new Date().toISOString(),
  });
  try {
    localStorage.setItem(NAMED_ROUTES_KEY, JSON.stringify(routes));
    setStatus(`Saved "${name}".`);
  } catch (err) {
    setStatus(`Could not save route: ${err.message}`);
    return;
  }
  renderSavedRoutesList();
}

export function renderSavedRoutesList() {
  const el = document.getElementById('savedRoutesList');
  const routes = loadNamedRoutes();
  if (routes.length === 0) {
    el.className = 'muted';
    el.textContent = 'No saved routes yet — plan a trip, then use "Save route" below to keep it here.';
    return;
  }
  el.className = '';
  const sorted = routes.slice().sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));
  el.innerHTML = sorted
    .map((r) => {
      const dist = routeDistanceKm(r.routeCoords);
      const when = new Date(r.savedAt).toLocaleDateString();
      return `<div class="saved-route-item">
        <span class="saved-route-info">
          <strong title="${escapeHtml(r.name)}">${escapeHtml(r.name)}</strong>
          <span class="saved-route-meta">${dist.toFixed(0)} km &middot; ${r.mode === 'bike' ? 'Cycling' : 'Hiking'} &middot; ${escapeHtml(when)}</span>
        </span>
        <span class="saved-route-actions">
          <button class="saved-route-load" data-id="${r.id}">Load</button>
          <button class="saved-route-delete" data-id="${r.id}" title="Delete">&times;</button>
        </span>
      </div>`;
    })
    .join('');

  el.querySelectorAll('.saved-route-load').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const r = routes.find((x) => x.id === btn.dataset.id);
      if (!r) return;
      resetAll();
      state.routeCoords = r.routeCoords;
      state.routeSource = 'preset'; // frozen coordinates, not an editable waypoint chain
      document.getElementById('mode').value = r.mode;
      document.getElementById('dailyDistance').value = r.dailyDistance;
      if (r.dayFlex !== undefined) document.getElementById('dayFlex').value = r.dayFlex;
      if (r.stayRadius !== undefined) document.getElementById('stayRadius').value = r.stayRadius;
      fitToCoords(state.routeCoords);
      renderWaypointList();
      hideRestoreBanner();
      setStatus(`Loaded "${r.name}" — planning…`);
      await finalizeAndRenderPlan();
    });
  });
  el.querySelectorAll('.saved-route-delete').forEach((btn) => {
    btn.addEventListener('click', () => {
      const remaining = routes.filter((x) => x.id !== btn.dataset.id);
      try {
        localStorage.setItem(NAMED_ROUTES_KEY, JSON.stringify(remaining));
      } catch (err) {
        console.warn('Could not update saved routes:', err.message);
      }
      renderSavedRoutesList();
    });
  });
}

document.getElementById('saveRouteNameInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('saveRouteBtn').click();
});

document.getElementById('saveRouteBtn').addEventListener('click', () => {
  if (!state.locked || !state.routeCoords || !state.routeCoords.length) {
    setStatus('Plan a trip first.');
    return;
  }
  const input = document.getElementById('saveRouteNameInput');
  const name = input.value.trim();
  if (!name) {
    setStatus('Enter a name for this route first.');
    return;
  }
  saveNamedRoute(name);
  input.value = '';
});
