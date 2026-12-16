// GPS capture and accuracy classification for retail Q12.
// Offline is NOT a failure: GPS works without a data connection.

export const GPS_ERROR = Object.freeze({
  PERMISSION_DENIED: 'permission_denied',
  POSITION_UNAVAILABLE: 'position_unavailable',
  TIMEOUT: 'timeout',
  UNSUPPORTED: 'unsupported',
  INSECURE_CONTEXT: 'insecure_context',
});

export class GpsError extends Error {
  constructor(code) {
    super(code);
    this.name = 'GpsError';
    this.code = code;
  }
}

export const DEFAULT_THRESHOLDS = Object.freeze({ acceptM: 25, warnUntilM: 50 });

/** @returns {'accept'|'warn'|'recapture'} */
export function classifyAccuracy(accuracyM, thresholds = DEFAULT_THRESHOLDS) {
  if (accuracyM <= thresholds.acceptM) return 'accept';
  if (accuracyM <= thresholds.warnUntilM) return 'warn';
  return 'recapture';
}

const BROWSER_CODES = { 1: GPS_ERROR.PERMISSION_DENIED, 2: GPS_ERROR.POSITION_UNAVAILABLE, 3: GPS_ERROR.TIMEOUT };

/**
 * One high-accuracy fix. Resolves to the engine value for question `gps`.
 * Dependencies are injectable so the logic is testable without a browser.
 */
export function captureGps({
  geolocation = globalThis.navigator?.geolocation,
  isSecureContext = globalThis.isSecureContext !== false,
  now = () => new Date().toISOString(),
  timeoutMs = 20000,
} = {}) {
  return new Promise((resolve, reject) => {
    if (!isSecureContext) return reject(new GpsError(GPS_ERROR.INSECURE_CONTEXT));
    if (!geolocation?.getCurrentPosition) return reject(new GpsError(GPS_ERROR.UNSUPPORTED));
    geolocation.getCurrentPosition(
      (pos) => resolve({
        status: 'captured',
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy_m: pos.coords.accuracy,
        captured_at: now(),
      }),
      (err) => reject(new GpsError(BROWSER_CODES[err?.code] ?? GPS_ERROR.POSITION_UNAVAILABLE)),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 },
    );
  });
}
