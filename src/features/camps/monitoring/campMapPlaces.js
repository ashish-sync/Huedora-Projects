import { INDIA_STATE_SHAPES } from '../../../shared/indiaStatesMap.js';
import { indiaStateKey } from '../../../shared/indiaStateKey.js';
import { INDIA_CITY_COORDS, cityKey } from '../../../shared/indiaCityCoords.js';
import { projectIndia } from '../../../shared/indiaMapView.js';

export const STATE_BY_KEY = new Map(INDIA_STATE_SHAPES.map((shape) => [shape.key, shape]));

/** Dots closer than this (map units, before zoom) are shown as one. */
const CLUSTER_GAP = 17;

/** Attendance, most urgent first: a dot takes the colour of its most urgent camp. */
export const ATTENDANCE_ORDER = ['investigate', 'late', 'awaiting', 'on_time'];

/**
 * Where a camp goes on the map: its map pin, else its city, else the middle of its state.
 * `approx` is true for anything but the pin. Null when the state is unknown too.
 */
export function placeCamp(row = {}) {
  const stateKey = indiaStateKey(row.state);
  const city = String(row.city || '').trim();
  const label = city || STATE_BY_KEY.get(stateKey)?.name || 'Pinned location';

  const pin = row.mapPoint ? projectIndia(row.mapPoint.lat, row.mapPoint.lng) : null;
  if (pin) return { point: pin, stateKey, label, approx: false };

  const key = cityKey(city);
  const coords = INDIA_CITY_COORDS[stateKey]?.[key] || INDIA_CITY_COORDS[stateKey]?.[key.replace(/ city$/, '')];
  if (coords) return { point: projectIndia(...coords), stateKey, label, approx: true };

  const shape = STATE_BY_KEY.get(stateKey);
  return shape ? { point: shape.center, stateKey, label, approx: true } : null;
}

function worstAttendance(camps) {
  return ATTENDANCE_ORDER.find((status) => camps.some((c) => c.row.attendanceStatus === status)) || 'awaiting';
}

/** Group placed camps into dots for the current zoom, biggest first. */
export function clusterCamps(placed, zoom = 1) {
  const spots = new Map();
  for (const camp of placed) {
    const key = camp.place.point.map((n) => n.toFixed(2)).join(',');
    if (!spots.has(key)) spots.set(key, { key, point: camp.place.point, camps: [] });
    spots.get(key).camps.push(camp);
  }
  const clusters = [];
  const gap = CLUSTER_GAP / zoom;
  for (const spot of [...spots.values()].sort((a, b) => b.camps.length - a.camps.length)) {
    const near = clusters.find((c) => Math.hypot(c.point[0] - spot.point[0], c.point[1] - spot.point[1]) < gap);
    if (near) near.camps.push(...spot.camps);
    else clusters.push({ ...spot, camps: [...spot.camps] });
  }
  return clusters.map((c) => {
    const names = [...new Set(c.camps.map((camp) => camp.place.label))];
    return {
      ...c,
      status: worstAttendance(c.camps),
      approx: c.camps.every((camp) => camp.place.approx),
      label: names.length === 1 ? names[0] : `${names[0]} +${names.length - 1}`,
    };
  });
}
