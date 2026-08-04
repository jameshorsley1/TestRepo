import { haversineKm, fetchWithTimeout } from './utils.js';
import { overpassQuery } from './overpass.js';

// Nudges OSRM toward a known route (EuroVelo, national/regional cycle network, etc.)
// wherever one usefully runs between two consecutive waypoints. Inserts at most ONE via
// point per leg — whichever candidate point adds the least detour. This used to insert up
// to 6 points per leg, ordered by crow-flies distance from the start — fine when they all
// come from one single ordered line, but auto-detection can pull points from several
// different (sometimes crossing) route relations near a waypoint, and "ordered by distance
// from A" doesn't mean "ordered along a coherent path" once points come from more than one
// source. That's what was producing zigzagging, "weird" routing. One point per leg can't
// zigzag — it trades tightly hugging the known route's exact shape for reliably not making
// a mess. This is a client-side approximation, not real routing-engine support for "prefer
// this route" — it can't force OSRM onto the reference line exactly, just encourage it.
export function biasWaypointsTowardRoute(waypoints, referenceCoords) {
  if (!referenceCoords || referenceCoords.length === 0) return waypoints;
  const enriched = [waypoints[0]];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const directDist = haversineKm(a, b);
    const maxDetourKm = Math.min(8, Math.max(1, directDist * 0.15));
    let best = null;
    for (const p of referenceCoords) {
      const detour = haversineKm(a, p) + haversineKm(p, b) - directDist;
      if (detour <= maxDetourKm && (!best || detour < best.detour)) {
        best = { p, detour };
      }
    }
    if (best) enriched.push(best.p);
    enriched.push(b);
  }
  return enriched;
}

// Session-lifetime caches: a location's nearby known routes, and a relation's geometry,
// don't change while you're planning, so once looked up they're never fetched again this
// session. Keyed to a ~1.1km grid rather than exact coordinates so a small drag of an
// existing waypoint reuses the cache instead of forcing a fresh lookup.
const nearbyRouteCache = new Map(); // "lat,lon" (rounded) -> relation id array
const relationPointsCache = new Map(); // relation id -> [lon,lat] point array

function cacheKeyForPoint(lon, lat) {
  return `${lat.toFixed(2)},${lon.toFixed(2)}`;
}

// Finds known cycle route relations (network=icn/ncn/rcn/lcn) near each waypoint.
// Relation *bbox* queries on Overpass are unreliable — confirmed by testing, they time out
// even on small areas, since Overpass has to evaluate every member of every candidate
// relation to test bbox intersection. A relation *around-a-point* query is a completely
// different, much cheaper code path — proven against real data, but the shared public
// instance's response time still varies with its current load, so this fails per-waypoint
// rather than per-plan: a slow/timed-out lookup for one point just means one fewer source
// of bias points, not a blocked plan. Uncached waypoints are looked up in parallel, and
// failures aren't cached (worth retrying later rather than giving up on a spot forever).
export async function findNearbyCycleRouteRelationIds(waypoints, radiusM = 3000) {
  const ids = new Set();
  await Promise.all(waypoints.map(async ([lon, lat]) => {
    const key = cacheKeyForPoint(lon, lat);
    if (nearbyRouteCache.has(key)) {
      nearbyRouteCache.get(key).forEach((id) => ids.add(id));
      return;
    }
    try {
      const data = await overpassQuery(
        `[out:json][timeout:10];relation["route"="bicycle"]["network"~"^[ilnr]cn$"](around:${radiusM},${lat},${lon});out tags;`,
        8000
      );
      const found = data.elements.filter((el) => el.type === 'relation').map((el) => el.id);
      nearbyRouteCache.set(key, found);
      found.forEach((id) => ids.add(id));
    } catch (err) {
      console.warn('Nearby cycle route lookup failed for one waypoint, continuing:', err.message);
    }
  }));
  return Array.from(ids);
}

// Flattens the member-way geometry of a handful of relations into a plain point cloud —
// for biasing purposes the points don't need to be stitched into one ordered line, just
// dense enough to score well against biasWaypointsTowardRoute's detour heuristic. Uncached
// relations are fetched in parallel.
export async function fetchRouteRelationPoints(relationIds) {
  const results = await Promise.all(relationIds.map(async (id) => {
    if (relationPointsCache.has(id)) return relationPointsCache.get(id);
    try {
      const data = await overpassQuery(`[out:json][timeout:20];relation(${id});(._;>>;);out geom;`, 15000);
      const pts = [];
      data.elements
        .filter((el) => el.type === 'way' && el.geometry)
        .forEach((w) => w.geometry.forEach((pt) => pts.push([pt.lon, pt.lat])));
      relationPointsCache.set(id, pts);
      return pts;
    } catch (err) {
      console.warn(`Could not fetch geometry for relation ${id}, skipping it:`, err.message);
      return [];
    }
  }));
  return results.flat();
}

export async function fetchOsrmRoute(waypoints, profile) {
  const coordStr = waypoints.map(([lon, lat]) => `${lon},${lat}`).join(';');
  const base = profile === 'bike'
    ? 'https://routing.openstreetmap.de/routed-bike/route/v1/bike/'
    : 'https://routing.openstreetmap.de/routed-foot/route/v1/foot/';
  const url = `${base}${coordStr}?overview=full&geometries=geojson`;
  const res = await fetchWithTimeout(url, {}, 15000);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!data.routes || !data.routes.length) throw new Error('no route found');
  return data.routes[0].geometry.coordinates;
}
