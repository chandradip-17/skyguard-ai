export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r;
  const dLon = (lon2 - lon1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Solar elevation in degrees (NOAA low-precision formula, good to about a degree). */
export function sunElevation(epoch: number, lat: number, lon: number) {
  const r = Math.PI / 180;
  const n = epoch / 86400000 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * n) * r;
  const l = (280.459 + 0.98564736 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * r;
  const e = (23.439 - 0.00000036 * n) * r;
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
  const dec = Math.asin(Math.sin(e) * Math.sin(l));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  const ha = (gmst * 15 + lon) * r - ra;
  return Math.asin(Math.sin(lat * r) * Math.sin(dec) + Math.cos(lat * r) * Math.cos(dec) * Math.cos(ha)) / r;
}

/** Moon phase from 0 (new) through 0.5 (full), from the mean synodic month. Mirrored in the southern hemisphere, where the lit side is reversed. */
export function moonPhase(epoch: number, lat: number) {
  const p = (((epoch - Date.UTC(2000, 0, 6, 18, 14)) / 86400000 / 29.530588853) % 1 + 1) % 1;
  return Math.round((lat < 0 ? 1 - p : p) * 100) / 100;
}
