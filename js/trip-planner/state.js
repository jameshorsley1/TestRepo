export const state = {
  waypoints: [],
  waypointLabels: [],
  waypointMarkers: [],
  routeCoords: null,
  routeSource: null, // 'clicks' | 'gpx' | 'preset'
  dayMarkers: [],
  stayMarkers: [], // { marker, el, dayIndex, stayId }
  selectedStays: {},
  days: null,
  profile: null,
  elevations: null,
  locked: false,
};

let hoverMarker = null;
export function getHoverMarker() { return hoverMarker; }
export function setHoverMarker(marker) { hoverMarker = marker; }

// Bumped at the start of every operation that ends in mutating state.routeCoords/state.days
// or re-rendering the itinerary (route fetch, plan, accommodation check). Each such
// operation captures the value at its own start and checks it hasn't moved on again before
// committing its results — if it has, a newer operation has started since and this one's
// results are stale and get silently dropped instead of rendering as "ghost" duplicate days.
let planGeneration = 0;
export function nextPlanGeneration() { return ++planGeneration; }
export function currentPlanGeneration() { return planGeneration; }
