import { state, nextPlanGeneration, currentPlanGeneration } from './state.js';
import { setStatus } from './utils.js';
import { setLine, fitToCoords, clearWaypointMarkers, clearDayMarkers, clearStayMarkers, hideHoverMarker, updatePreviewLine } from './map.js';
import { fetchOsrmRoute, biasWaypointsTowardRoute, findNearbyCycleRouteRelationIds, fetchRouteRelationPoints } from './routing.js';
import { fetchElevations, buildElevationProfile, nearestIndexToTarget, pickCandidates, pickBestCandidate, renderFullElevationProfile } from './elevation.js';
import { fetchAccommodation, fetchAccommodationNearCandidates, fetchTerrainSurface } from './accommodation.js';
import { renderAllDayCards, renderTripSummary } from './rendering.js';
import { renderWaypointList } from './waypoints.js';
import { savePlan } from './storage.js';

// Re-fetches the OSRM route from the current waypoints (if applicable) and re-plans.
// Shared by the Plan trip button and by any edit made after a plan already exists
// (drag, insert-on-line, remove, undo, adding a stay to the route).
export async function fetchRouteAndFinalize() {
  const myGeneration = nextPlanGeneration();
  if (state.routeSource !== 'gpx' && state.routeSource !== 'preset') {
    if (state.waypoints.length < 2) {
      setStatus('Add at least two points first — search above, click the map, or import a GPX file.');
      return false;
    }
    const mode = document.getElementById('mode').value;
    let biasPoints = [];
    if (mode === 'bike' && document.getElementById('autoPreferCycleRoutes').checked) {
      try {
        setStatus('Looking for known cycle routes near your points…');
        const relIds = await findNearbyCycleRouteRelationIds(state.waypoints);
        if (relIds.length > 0) {
          const autoPoints = await fetchRouteRelationPoints(relIds.slice(0, 6));
          biasPoints = biasPoints.concat(autoPoints);
        }
      } catch (err) {
        console.warn('Auto cycle-route matching failed, routing without it:', err.message);
      }
    }
    if (myGeneration !== currentPlanGeneration()) return false; // a newer edit superseded this one
    const routingWaypoints = biasPoints.length > 0
      ? biasWaypointsTowardRoute(state.waypoints, biasPoints)
      : state.waypoints;
    try {
      const routeCoords = await fetchOsrmRoute(routingWaypoints, mode);
      if (myGeneration !== currentPlanGeneration()) return false;
      state.routeCoords = routeCoords;
      setStatus('');
    } catch (err) {
      if (myGeneration !== currentPlanGeneration()) return false;
      state.routeCoords = state.waypoints.slice();
      setStatus(`Routing service unreachable (${err.message}) — showing a straight line between your points instead.`);
    }
    state.routeSource = 'clicks';
  }
  if (myGeneration !== currentPlanGeneration()) return false;
  await finalizeAndRenderPlan();
  return true;
}

export async function handleWaypointsChanged() {
  updatePreviewLine();
  renderWaypointList();
  if (state.locked) {
    try {
      await fetchRouteAndFinalize();
    } catch (err) {
      setStatus(`Replan failed: ${err.message}`);
    }
  }
}

// Fast pass: route + elevation + day distances/ascent/terrain, no accommodation lookups.
// Accommodation is a separate, explicit step (see checkAccommodationForAllDays) so
// planning/replanning stays quick.
export async function finalizeAndRenderPlan() {
  const myGeneration = nextPlanGeneration();
  setLine(state.routeCoords);
  state.locked = true;
  clearDayMarkers();
  clearStayMarkers();
  state.selectedStays = {};
  document.getElementById('tripSummary').style.display = 'none';
  document.getElementById('days').innerHTML = '<div class="muted">Building itinerary&hellip;</div>';
  document.getElementById('transitResults').innerHTML =
    '<div class="muted">Plan a trip, then enter where you\'re starting from to check transit to the trailhead and back.</div>';
  document.getElementById('elevationBar').innerHTML = '<div class="elev-empty muted">Building elevation profile&hellip;</div>';

  const targetKm = parseFloat(document.getElementById('dailyDistance').value) || 20;
  const coords = state.routeCoords;

  let elevations = null;
  try {
    elevations = await fetchElevations(coords);
  } catch (err) {
    console.warn('Elevation lookup failed, continuing on flat distance only:', err.message);
  }

  if (myGeneration !== currentPlanGeneration()) return; // superseded while fetching elevation

  const profile = buildElevationProfile(coords, elevations);
  const days = await runDayLoop(coords, profile, targetKm, 0, 0, false);

  if (myGeneration !== currentPlanGeneration()) return; // superseded while building the day list

  state.profile = profile;
  state.elevations = elevations;
  state.days = days;

  renderAllDayCards(days, elevations, profile);
  setStatus('');
  fitToCoords(coords);
  renderTripSummary(profile, elevations);
  renderFullElevationProfile(profile, elevations, days, coords);
  savePlan(targetKm);
}

// Slower pass: (re)computes accommodation for every day, using the day-flex tolerance to
// shift a day's end toward wherever a stay actually exists, cascading into the next day's
// start. Triggered explicitly by the "Check accommodation" button.
export async function checkAccommodationForAllDays() {
  if (!state.days || !state.routeCoords || !state.profile) {
    setStatus('Plan a trip first.');
    return;
  }
  const myGeneration = nextPlanGeneration();
  const targetKm = parseFloat(document.getElementById('dailyDistance').value) || 20;
  const toleranceKm = Math.max(0, parseFloat(document.getElementById('dayFlex').value) || 0);
  const radiusKm = parseFloat(document.getElementById('stayRadius').value) || 2;

  clearStayMarkers();
  state.selectedStays = {};
  const days = await runDayLoop(state.routeCoords, state.profile, targetKm, toleranceKm, radiusKm, true);

  if (myGeneration !== currentPlanGeneration()) return; // an edit made while checking superseded this

  state.days = days;
  renderAllDayCards(days, state.elevations, state.profile);
  setStatus('');
  renderFullElevationProfile(state.profile, state.elevations, days, state.routeCoords);
}

// Shared day-splitting loop. withAccommodation=false just places day boundaries by
// effort-adjusted distance (fast, no Overpass calls beyond the cheap terrain sample).
// withAccommodation=true additionally searches for stays and — if dayFlex > 0 — can shift
// a day's boundary within that tolerance to land near one, cascading into later days.
async function runDayLoop(coords, profile, targetKm, toleranceKm, radiusKm, withAccommodation) {
  const totalEffective = profile.cumEffective[profile.cumEffective.length - 1];
  const numDays = Math.max(1, Math.round(totalEffective / targetKm) || 1);
  const idealPerDay = totalEffective / numDays;

  const days = [];
  let startIdx = 0;
  for (let d = 1; d <= numDays; d++) {
    const isLastDay = d === numDays;
    const targetCum = profile.cumEffective[startIdx] + idealPerDay;
    if (withAccommodation) setStatus(`Checking accommodation for day ${d} of ${numDays}…`);

    let endIdx;
    let stays = [];
    let adjusted = false;

    if (!withAccommodation) {
      endIdx = isLastDay ? coords.length - 1 : nearestIndexToTarget(profile.cumEffective, startIdx, targetCum);
    } else if (isLastDay) {
      endIdx = coords.length - 1;
      try {
        stays = await fetchAccommodation(coords[endIdx][0], coords[endIdx][1], radiusKm * 1000);
      } catch (err) {
        stays = [];
      }
    } else if (toleranceKm > 0) {
      const candidates = pickCandidates(profile.cumEffective, startIdx, targetCum, toleranceKm);
      const plainIdx = nearestIndexToTarget(profile.cumEffective, startIdx, targetCum);
      let accommodations = [];
      try {
        accommodations = await fetchAccommodationNearCandidates(coords, candidates, radiusKm * 1000);
      } catch (err) {
        accommodations = [];
      }
      const best = pickBestCandidate(candidates, coords, accommodations, profile.cumEffective, targetCum, radiusKm);
      if (best) {
        endIdx = best.idx;
        stays = best.stays;
        adjusted = best.idx !== plainIdx;
      } else {
        endIdx = plainIdx;
        try {
          stays = await fetchAccommodation(coords[endIdx][0], coords[endIdx][1], radiusKm * 1000);
        } catch (err) {
          stays = [];
        }
      }
    } else {
      endIdx = nearestIndexToTarget(profile.cumEffective, startIdx, targetCum);
      try {
        stays = await fetchAccommodation(coords[endIdx][0], coords[endIdx][1], radiusKm * 1000);
      } catch (err) {
        stays = [];
      }
    }

    if (endIdx <= startIdx) endIdx = Math.min(startIdx + 1, coords.length - 1);

    let terrain = null;
    try {
      terrain = await fetchTerrainSurface(coords, startIdx, endIdx);
    } catch (err) {
      terrain = null;
    }

    days.push({
      index: d,
      startIdx,
      endIdx,
      distanceKm: profile.cumDist[endIdx] - profile.cumDist[startIdx],
      ascentM: profile.cumAscent ? profile.cumAscent[endIdx] - profile.cumAscent[startIdx] : null,
      descentM: profile.cumDescent ? profile.cumDescent[endIdx] - profile.cumDescent[startIdx] : null,
      endCoord: coords[endIdx],
      stays,
      terrain,
      adjusted,
      checked: withAccommodation,
    });
    startIdx = endIdx;
  }
  return days;
}

export function resetAll() {
  nextPlanGeneration(); // invalidate any replan/accommodation-check still in flight
  state.waypoints = [];
  state.waypointLabels = [];
  state.routeCoords = null;
  state.routeSource = null;
  state.locked = false;
  state.selectedStays = {};
  state.days = null;
  state.profile = null;
  state.elevations = null;
  clearWaypointMarkers();
  clearDayMarkers();
  clearStayMarkers();
  hideHoverMarker();
  setLine([]);
  document.getElementById('days').innerHTML = '';
  document.getElementById('tripSummary').style.display = 'none';
  document.getElementById('tripSummaryText').innerHTML = '';
  document.getElementById('transitResults').innerHTML =
    '<div class="muted">Plan a trip, then enter where you\'re starting from to check transit to the trailhead and back.</div>';
  document.getElementById('elevationBar').innerHTML =
    '<div class="elev-empty muted">Plan a trip to see the full route elevation profile here.</div>';
  renderWaypointList();
  setStatus('');
}
