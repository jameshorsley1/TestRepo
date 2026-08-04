import { state } from './state.js';
import { escapeHtml, geocode } from './utils.js';
import { map, addWaypointMarker } from './map.js';
import { handleWaypointsChanged } from './planning.js';

export function moveWaypoint(from, to) {
  if (to < 0 || to >= state.waypoints.length) return;
  const [wp] = state.waypoints.splice(from, 1);
  state.waypoints.splice(to, 0, wp);
  const [label] = state.waypointLabels.splice(from, 1);
  state.waypointLabels.splice(to, 0, label);
  const [marker] = state.waypointMarkers.splice(from, 1);
  state.waypointMarkers.splice(to, 0, marker);
  handleWaypointsChanged();
}

// --- Route points list — Strava-style: dot + inline search per waypoint, plus a
// trailing empty row to add the next one. ---
export function renderWaypointList() {
  const el = document.getElementById('waypointList');
  if (state.routeSource === 'gpx' || state.routeSource === 'preset') {
    el.className = 'muted';
    const n = state.routeCoords ? state.routeCoords.length : 0;
    el.textContent = `Route loaded (${n} points) from ${state.routeSource === 'gpx' ? 'a GPX import' : 'a loaded route'}. Click Clear to start over with map points.`;
    return;
  }
  el.className = '';
  el.innerHTML = '';

  state.waypoints.forEach((wp, i) => {
    const dotClass = i === 0 ? 'start' : (i === state.waypoints.length - 1 ? 'end' : 'via');
    const label = state.waypointLabels[i] || `${wp[1].toFixed(4)}, ${wp[0].toFixed(4)}`;
    el.appendChild(buildWaypointRow({ dotClass, value: label, index: i, isAddRow: false }));
  });

  el.appendChild(buildWaypointRow({
    dotClass: 'add',
    value: '',
    isAddRow: true,
    placeholder: state.waypoints.length === 0 ? 'Search a place to start, or click the map' : 'Add a waypoint…',
  }));
}

export function buildWaypointRow({ dotClass, value, isAddRow, index, placeholder }) {
  const row = document.createElement('div');
  row.className = 'wp-row';

  const dot = document.createElement('span');
  dot.className = `wp-dot wp-dot-${dotClass}`;
  row.appendChild(dot);

  const field = document.createElement('div');
  field.className = 'wp-field';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'wp-input';
  input.value = value;
  input.placeholder = placeholder || 'Search a place…';
  field.appendChild(input);
  const suggestions = document.createElement('div');
  suggestions.className = 'wp-suggestions';
  field.appendChild(suggestions);
  row.appendChild(field);

  if (!isAddRow) {
    const upBtn = document.createElement('button');
    upBtn.className = 'waypoint-move';
    upBtn.innerHTML = '&uarr;';
    upBtn.title = 'Move earlier in the route';
    upBtn.disabled = index === 0;
    upBtn.addEventListener('click', () => moveWaypoint(index, index - 1));
    row.appendChild(upBtn);

    const downBtn = document.createElement('button');
    downBtn.className = 'waypoint-move';
    downBtn.innerHTML = '&darr;';
    downBtn.title = 'Move later in the route';
    downBtn.disabled = index === state.waypoints.length - 1;
    downBtn.addEventListener('click', () => moveWaypoint(index, index + 1));
    row.appendChild(downBtn);

    const removeBtn = document.createElement('button');
    removeBtn.className = 'waypoint-remove';
    removeBtn.innerHTML = '&times;';
    removeBtn.title = 'Remove';
    removeBtn.addEventListener('click', () => {
      state.waypoints.splice(index, 1);
      state.waypointLabels.splice(index, 1);
      const marker = state.waypointMarkers.splice(index, 1)[0];
      if (marker) marker.remove();
      handleWaypointsChanged();
    });
    row.appendChild(removeBtn);
  }

  let debounceTimer = null;
  input.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    const query = input.value.trim();
    if (!query) { suggestions.innerHTML = ''; return; }
    debounceTimer = setTimeout(async () => {
      suggestions.innerHTML = '<div class="wp-suggestion-hint">Searching&hellip;</div>';
      try {
        const results = await geocode(query);
        if (input.value.trim() !== query) return; // stale response, input changed since
        if (!results.length) {
          suggestions.innerHTML = '<div class="wp-suggestion-hint">No matches found.</div>';
          return;
        }
        suggestions.innerHTML = results
          .map((r, ri) => `<div class="wp-suggestion" data-ri="${ri}">${escapeHtml(r.display_name)}</div>`)
          .join('');
        suggestions.querySelectorAll('.wp-suggestion').forEach((s) => {
          s.addEventListener('click', () => {
            const r = results[Number(s.dataset.ri)];
            const lonlat = [parseFloat(r.lon), parseFloat(r.lat)];
            const shortLabel = r.display_name.split(',').slice(0, 2).join(',');
            if (isAddRow) {
              state.waypoints.push(lonlat);
              state.waypointLabels.push(shortLabel);
              state.waypointMarkers.push(addWaypointMarker(lonlat));
            } else {
              state.waypoints[index] = lonlat;
              state.waypointLabels[index] = shortLabel;
              if (state.waypointMarkers[index]) state.waypointMarkers[index].setLngLat(lonlat);
            }
            suggestions.innerHTML = '';
            map.flyTo({ center: lonlat, zoom: 12 });
            handleWaypointsChanged();
          });
        });
      } catch (err) {
        suggestions.innerHTML = `<div class="wp-suggestion-hint">Search failed: ${escapeHtml(err.message)}</div>`;
      }
    }, 400);
  });

  return row;
}
