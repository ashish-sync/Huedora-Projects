/** Break time in whole minutes: "45 min", or "3 h 05 min" from two hours up. */
export function duration(ms) {
  const minutes = Math.floor(ms / 60_000);
  return minutes < 120 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}
