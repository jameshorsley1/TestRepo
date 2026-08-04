import { state, getHoverMarker, setHoverMarker } from './state.js';
import { handleWaypointsChanged } from './planning.js';
import { haversineKm } from './utils.js';
import { renderWaypointList } from './waypoints.js';

export const map = new maplibregl.Map({
  container: 'map',
  maxPitch: 75,
  style: {
    version: 8,
    sources: {
      osm: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      },
      terrainSource: {
        type: 'raster-dem',
        tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 15,
        encoding: 'terrarium',
      },
      waymarkedCycling: {
        type: 'raster',
        tiles: ['https://tile.waymarkedtrails.org/cycling/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 18,
        attribution: 'Cycle routes &copy; <a href="https://cycling.waymarkedtrails.org">waymarkedtrails.org</a> (OSM data, CC-BY-SA)',
      },
      waymarkedHiking: {
        type: 'raster',
        tiles: ['https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 18,
        attribution: 'Hiking routes &copy; <a href="https://hiking.waymarkedtrails.org">waymarkedtrails.org</a> (OSM data, CC-BY-SA)',
      },
    },
    layers: [
      { id: 'osm-tiles', type: 'raster', source: 'osm' },
      { id: 'waymarked-cycling-layer', type: 'raster', source: 'waymarkedCycling', layout: { visibility: 'none' } },
      { id: 'waymarked-hiking-layer', type: 'raster', source: 'waymarkedHiking', layout: { visibility: 'none' } },
    ],
    sky: { 'sky-color': '#87ceeb', 'sky-horizon-blend': 0.5, 'horizon-color': '#f0f8ff', 'horizon-fog-blend': 0.5 },
  },
  center: [-3.16, 54.45], // Lake District, UK — terrain-rich default view
  zoom: 11,
});
map.addControl(new maplibregl.NavigationControl(), 'top-left');

document.getElementById('toggleCycleRoutes').addEventListener('change', (e) => {
  map.setLayoutProperty('waymarked-cycling-layer', 'visibility', e.target.checked ? 'visible' : 'none');
});
document.getElementById('toggleHikeRoutes').addEventListener('change', (e) => {
  map.setLayoutProperty('waymarked-hiking-layer', 'visibility', e.target.checked ? 'visible' : 'none');
});

document.getElementById('toggleTerrain').addEventListener('change', (e) => {
  if (e.target.checked) {
    map.setTerrain({ source: 'terrainSource', exaggeration: 1.4 });
    map.easeTo({ pitch: 60, bearing: -17, duration: 800 });
  } else {
    map.setTerrain(null);
    map.easeTo({ pitch: 0, bearing: 0, duration: 800 });
  }
});

map.on('load', () => {
  map.addSource('route', { type: 'geojson', data: emptyLine() });
  map.addLayer({
    id: 'route-line',
    type: 'line',
    source: 'route',
    paint: { 'line-color': '#2563eb', 'line-width': 4 },
  });
  // Invisible, much wider duplicate of the route line used only for hit-testing —
  // the visible 4px line is too thin to reliably click or grab otherwise.
  map.addLayer({
    id: 'route-line-hitarea',
    type: 'line',
    source: 'route',
    paint: { 'line-color': '#000000', 'line-opacity': 0, 'line-width': 22 },
  });
  map.on('mouseenter', 'route-line-hitarea', () => { map.getCanvas().style.cursor = 'grab'; });
  map.on('mouseleave', 'route-line-hitarea', () => { map.getCanvas().style.cursor = ''; });
});

export function addWaypointMarker(lonlat) {
  const marker = new maplibregl.Marker({ color: '#2563eb', draggable: true }).setLngLat(lonlat).addTo(map);
  marker.on('dragend', () => {
    const idx = state.waypointMarkers.indexOf(marker);
    if (idx === -1) return;
    const { lng, lat } = marker.getLngLat();
    state.waypoints[idx] = [lng, lat];
    state.waypointLabels[idx] = null;
    handleWaypointsChanged();
  });
  return marker;
}

// Detour heuristic: which existing segment (i, i+1) gets least distorted by inserting
// clickPoint into it. Used to place a click-on-the-line insertion (or a selected stay)
// at a sensible spot without needing the dense OSRM geometry.
export function findInsertIndex(waypoints, clickPoint) {
  if (waypoints.length < 2) return waypoints.length;
  let bestIdx = 1;
  let bestScore = Infinity;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const score = haversineKm(waypoints[i], clickPoint) + haversineKm(clickPoint, waypoints[i + 1]) - haversineKm(waypoints[i], waypoints[i + 1]);
    if (score < bestScore) { bestScore = score; bestIdx = i + 1; }
  }
  return bestIdx;
}

// Press-and-drag directly on the route line: inserts a new point where you grab it and
// follows the cursor live until release, at which point it settles in (and replans if a
// plan already exists). A plain click with no movement just inserts it in place.
map.on('mousedown', 'route-line-hitarea', (e) => {
  if (state.routeSource === 'gpx' || state.routeSource === 'preset') return;
  if (state.waypoints.length < 2) return;
  e.preventDefault();

  const lonlat = [e.lngLat.lng, e.lngLat.lat];
  const insertIdx = findInsertIndex(state.waypoints, lonlat);
  state.waypoints.splice(insertIdx, 0, lonlat);
  state.waypointLabels.splice(insertIdx, 0, null);
  const marker = addWaypointMarker(lonlat);
  state.waypointMarkers.splice(insertIdx, 0, marker);
  updatePreviewLine();
  renderWaypointList();

  map.dragPan.disable();
  map.getCanvas().style.cursor = 'grabbing';

  const onMove = (moveEvent) => {
    const idx = state.waypointMarkers.indexOf(marker);
    if (idx === -1) return;
    const newLonLat = [moveEvent.lngLat.lng, moveEvent.lngLat.lat];
    state.waypoints[idx] = newLonLat;
    marker.setLngLat(newLonLat);
    updatePreviewLine();
  };
  const onUp = () => {
    map.off('mousemove', onMove);
    map.off('touchmove', onMove);
    map.off('mouseup', onUp);
    map.off('touchend', onUp);
    map.dragPan.enable();
    map.getCanvas().style.cursor = '';
    handleWaypointsChanged();
  };
  map.on('mousemove', onMove);
  map.on('touchmove', onMove);
  map.on('mouseup', onUp);
  map.on('touchend', onUp);
});

map.on('click', (e) => {
  if (state.routeSource === 'gpx' || state.routeSource === 'preset') return;
  if (state.waypoints.length >= 2) {
    const hits = map.queryRenderedFeatures(e.point, { layers: ['route-line-hitarea'] });
    if (hits.length > 0) return; // handled by the mousedown drag-insert handler above
  }
  const lonlat = [e.lngLat.lng, e.lngLat.lat];
  state.waypoints.push(lonlat);
  state.waypointLabels.push(null);
  state.waypointMarkers.push(addWaypointMarker(lonlat));
  handleWaypointsChanged();
});

export function clearWaypointMarkers() {
  state.waypointMarkers.forEach(m => m.remove());
  state.waypointMarkers = [];
}
export function clearDayMarkers() {
  state.dayMarkers.forEach(m => m.remove());
  state.dayMarkers = [];
}
export function clearStayMarkers() {
  state.stayMarkers.forEach(({ marker }) => marker.remove());
  state.stayMarkers = [];
}
export function hideHoverMarker() {
  const hoverMarker = getHoverMarker();
  if (hoverMarker) hoverMarker.remove();
}
export function showHoverMarker(lonlat) {
  let hoverMarker = getHoverMarker();
  if (!hoverMarker) {
    const el = document.createElement('div');
    el.className = 'hover-marker';
    hoverMarker = new maplibregl.Marker({ element: el });
    setHoverMarker(hoverMarker);
  }
  hoverMarker.setLngLat(lonlat).addTo(map);
}

export function updatePreviewLine() {
  if (!state.locked) setLine(state.waypoints);
}

export function emptyLine() {
  return { type: 'Feature', geometry: { type: 'LineString', coordinates: [] }, properties: {} };
}

export function setLine(coords) {
  const source = map.getSource('route');
  if (!source) return;
  source.setData({
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: coords },
    properties: {},
  });
}

export function fitToCoords(coords) {
  if (!coords.length) return;
  const bounds = coords.reduce(
    (b, c) => b.extend(c),
    new maplibregl.LngLatBounds(coords[0], coords[0])
  );
  map.fitBounds(bounds, { padding: 60, maxZoom: 14 });
}
