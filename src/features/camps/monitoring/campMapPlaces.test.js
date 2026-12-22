import { describe, expect, it } from 'vitest';
import { INDIA_CITY_COORDS } from '../../../shared/indiaCityCoords.js';
import { projectIndia } from '../../../shared/indiaMapView.js';
import { STATE_BY_KEY, clusterCamps, placeCamp } from './campMapPlaces.js';

/** Is a point inside a state's outline? */
function inside(shape, [x, y]) {
  let hit = false;
  for (const ring of shape.d.split('M').filter(Boolean)) {
    const pts = ring.replace(/Z/g, '').split('L').map((p) => p.trim().split(/[ ,]+/).map(Number));
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
  }
  return hit;
}

describe('placeCamp', () => {
  it('has every listed city inside its own state', () => {
    const wrong = [];
    for (const [state, cities] of Object.entries(INDIA_CITY_COORDS)) {
      for (const [city, coords] of Object.entries(cities)) {
        if (!inside(STATE_BY_KEY.get(state), projectIndia(...coords))) wrong.push(`${city}, ${state}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('uses the map pin, then the city, then the state, then gives up', () => {
    const pinned = placeCamp({ city: 'Pune', state: 'Maharashtra', mapPoint: { lat: 18.6, lng: 73.9 } });
    expect(pinned).toMatchObject({ approx: false, stateKey: 'maharashtra', point: projectIndia(18.6, 73.9) });
    expect(placeCamp({ city: 'Pune City', state: 'MH' })).toMatchObject({ approx: true, point: projectIndia(18.52, 73.856) });
    expect(placeCamp({ city: 'Udaipur', state: 'Tripura' }).point).not.toEqual(placeCamp({ city: 'Udaipur', state: 'Rajasthan' }).point);
    expect(placeCamp({ city: 'Smalltown', state: 'Odisha' })).toMatchObject({ approx: true, label: 'Smalltown', point: STATE_BY_KEY.get('odisha').center });
    // A pin outside India (a wrong or swapped one) falls back to the city.
    expect(placeCamp({ city: 'Pune', state: 'Maharashtra', mapPoint: { lat: 73.9, lng: 18.6 } }).approx).toBe(true);
    expect(placeCamp({ city: '', state: '' })).toBeNull();
  });
});

describe('clusterCamps', () => {
  const camp = (city, attendanceStatus) => {
    const row = { city, state: 'Maharashtra', attendanceStatus };
    return { row, place: placeCamp(row) };
  };

  it('joins close places, splits them on zoom, and shows the most urgent camp', () => {
    const camps = [camp('Mumbai', 'on_time'), camp('Pune', 'investigate'), camp('Pune', 'on_time'), camp('Nagpur', 'awaiting')];
    const wide = clusterCamps(camps);
    expect(wide.map((c) => [c.label, c.camps.length, c.status])).toEqual([['Pune +1', 3, 'investigate'], ['Nagpur', 1, 'awaiting']]);
    expect(clusterCamps(camps, 2.7).map((c) => c.label).sort()).toEqual(['Mumbai', 'Nagpur', 'Pune']);
  });
});
