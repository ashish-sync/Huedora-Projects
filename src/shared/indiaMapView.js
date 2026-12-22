import { INDIA_MAP_VIEW } from './indiaStatesMap.js';

/** [x, y] on the India map for a latitude and longitude, or null when it is off the map. */
export function projectIndia(lat, lng) {
  const { width, height, minLon, maxLon, minLat, maxLat } = INDIA_MAP_VIEW;
  if (!(lat >= minLat && lat <= maxLat && lng >= minLon && lng <= maxLon)) return null;
  return [((lng - minLon) / (maxLon - minLon)) * width, ((maxLat - lat) / (maxLat - minLat)) * height];
}

/** The frame around one state: padded, and kept to the map's shape. */
export function stateFrame(box) {
  const [x0, y0, x1, y1] = box;
  const ratio = INDIA_MAP_VIEW.width / INDIA_MAP_VIEW.height;
  let w = Math.max(40, (x1 - x0) * 1.3);
  let h = Math.max(46, (y1 - y0) * 1.3);
  if (w / h > ratio) h = w / ratio;
  else w = h * ratio;
  const x = Math.max(0, Math.min((x0 + x1) / 2 - w / 2, INDIA_MAP_VIEW.width - w));
  const y = Math.max(0, Math.min((y0 + y1) / 2 - h / 2, INDIA_MAP_VIEW.height - h));
  return { x, y, w, h };
}
