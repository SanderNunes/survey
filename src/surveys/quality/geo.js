const R = 6371008.8; // mean Earth radius, metres
const rad = (d) => (d * Math.PI) / 180;

export function haversineMeters(a, b) {
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Two fixes are "close" when within radiusM. Fixes whose own accuracy is worse
 * than maxAccuracyM are never matched: they cannot support a duplicate claim
 * (they are flagged for accuracy separately).
 */
export function closeFixes(a, b, radiusM, maxAccuracyM) {
  if (!a || !b) return false;
  if ((a.accuracy_m ?? 0) > maxAccuracyM || (b.accuracy_m ?? 0) > maxAccuracyM) return false;
  return haversineMeters(a, b) <= radiusM;
}
