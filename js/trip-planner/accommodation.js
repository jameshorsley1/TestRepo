import { haversineKm } from './utils.js';
import { overpassQuery } from './overpass.js';

const ACCOMMODATION_FILTER = '["tourism"~"^(hotel|hostel|guest_house|camp_site|alpine_hut|wilderness_hut)$"]';

export function mapAccommodationElement(el) {
  return {
    id: el.id,
    name: (el.tags && el.tags.name) || `Unnamed ${el.tags ? el.tags.tourism : 'stay'}`,
    type: el.tags ? el.tags.tourism : 'stay',
    lat: el.lat,
    lon: el.lon,
  };
}

export async function fetchAccommodation(lon, lat, radiusM = 2000) {
  const query = `[out:json][timeout:20];(node${ACCOMMODATION_FILTER}(around:${radiusM},${lat},${lon}););out body;`;
  const data = await overpassQuery(query);
  return data.elements
    .map(mapAccommodationElement)
    .map((a) => ({ ...a, distanceKm: haversineKm([lon, lat], [a.lon, a.lat]) }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 6);
}

export async function fetchAccommodationNearCandidates(coords, candidateIdxs, radiusM) {
  const clauses = candidateIdxs
    .map((i) => {
      const [lon, lat] = coords[i];
      return `node${ACCOMMODATION_FILTER}(around:${radiusM},${lat},${lon});`;
    })
    .join('\n');
  const query = `[out:json][timeout:25];(${clauses});out body;`;
  const data = await overpassQuery(query, 20000);
  return data.elements.map(mapAccommodationElement);
}

const SURFACE_PAVED = new Set(['paved', 'asphalt', 'concrete', 'concrete:plates', 'concrete:lanes', 'paving_stones', 'sett', 'cobblestone', 'metal', 'wood']);
const SURFACE_UNPAVED = new Set(['unpaved', 'gravel', 'dirt', 'grass', 'ground', 'sand', 'compacted', 'fine_gravel', 'pebblestone', 'mud', 'earth', 'woodchips']);
const HIGHWAY_PAVED = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'living_street', 'unclassified', 'cycleway', 'service']);
const HIGHWAY_UNPAVED = new Set(['track', 'path', 'bridleway']);

// Best-effort terrain surface: samples a handful of points along the day's stretch of route
// and looks at the nearest tagged OSM way at each — not authoritative, just a rough signal.
export async function fetchTerrainSurface(coords, startIdx, endIdx) {
  const n = 5;
  const idxSet = new Set();
  for (let k = 0; k < n; k++) {
    idxSet.add(startIdx + Math.round((k / (n - 1)) * (endIdx - startIdx)));
  }
  const idxs = Array.from(idxSet);
  const clauses = idxs
    .map((i) => {
      const [lon, lat] = coords[i];
      return `way(around:20,${lat},${lon})[highway];`;
    })
    .join('\n');
  const query = `[out:json][timeout:20];(${clauses});out tags;`;
  const data = await overpassQuery(query);

  let paved = 0, unpaved = 0, unknown = 0;
  data.elements.forEach((el) => {
    const tags = el.tags || {};
    if (tags.surface && SURFACE_PAVED.has(tags.surface)) paved++;
    else if (tags.surface && SURFACE_UNPAVED.has(tags.surface)) unpaved++;
    else if (!tags.surface && HIGHWAY_PAVED.has(tags.highway)) paved++;
    else if (!tags.surface && HIGHWAY_UNPAVED.has(tags.highway)) unpaved++;
    else unknown++;
  });

  let label = 'Unknown';
  if (paved > 0 && unpaved === 0) label = 'Paved';
  else if (unpaved > 0 && paved === 0) label = 'Unpaved';
  else if (paved > 0 && unpaved > 0) label = 'Mixed';
  return { label, paved, unpaved, unknown };
}
