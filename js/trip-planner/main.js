import { state } from './state.js';
import { setStatus, parseGpx } from './utils.js';
import { setLine, fitToCoords } from './map.js';
import { resetAll, handleWaypointsChanged, fetchRouteAndFinalize, checkAccommodationForAllDays } from './planning.js';
import { renderWaypointList } from './waypoints.js';
import { renderSavedRoutesList, loadSavedPlan, showRestoreBanner, hideRestoreBanner } from './storage.js';
import './transit.js';

document.getElementById('undoBtn').addEventListener('click', () => {
  if (state.routeSource === 'gpx' || state.routeSource === 'preset' || state.waypoints.length === 0) return;
  state.waypoints.pop();
  state.waypointLabels.pop();
  const marker = state.waypointMarkers.pop();
  if (marker) marker.remove();
  handleWaypointsChanged();
});

document.getElementById('clearBtn').addEventListener('click', resetAll);

document.getElementById('gpxFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const coords = parseGpx(text);
    resetAll();
    state.routeCoords = coords;
    state.routeSource = 'gpx';
    setLine(coords);
    fitToCoords(coords);
    renderWaypointList();
    setStatus(`Imported ${coords.length} points from ${file.name}. Click Plan trip to segment it.`);
  } catch (err) {
    setStatus(`Could not read GPX file: ${err.message}`);
  }
});

document.getElementById('planBtn').addEventListener('click', async () => {
  try {
    setStatus('');
    hideRestoreBanner();
    await fetchRouteAndFinalize();
  } catch (err) {
    setStatus(`Something went wrong: ${err.message}`);
  }
});

document.getElementById('checkAccommodationBtn').addEventListener('click', () => {
  checkAccommodationForAllDays().catch((err) => setStatus(`Accommodation check failed: ${err.message}`));
});

renderWaypointList();
renderSavedRoutesList();

const savedPlan = loadSavedPlan();
if (savedPlan && savedPlan.routeCoords && savedPlan.routeCoords.length) {
  showRestoreBanner(savedPlan);
}
