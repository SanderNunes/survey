import { describe, expect, it } from 'vitest';
import {
  GPS_ERROR, GpsError, captureGps, classifyAccuracy,
} from './gps.js';
import {
  MAX_INPUT_BYTES, computeTargetSize, compressImage, preparePhoto, sha256Hex, validateImageFile,
} from './photo.js';

describe('classifyAccuracy boundaries (25 / 50 m)', () => {
  it.each([[0, 'accept'], [25, 'accept'], [26, 'warn'], [50, 'warn'], [51, 'recapture'], [500, 'recapture']])(
    '%i m -> %s', (m, expected) => expect(classifyAccuracy(m)).toBe(expected),
  );
  it('uses campaign thresholds when provided', () => {
    expect(classifyAccuracy(30, { acceptM: 10, warnUntilM: 20 })).toBe('recapture');
  });
});

describe('captureGps', () => {
  const geo = (impl) => ({ getCurrentPosition: impl });
  const ok = geo((success, _err, opts) => {
    ok.opts = opts;
    success({ coords: { latitude: -8.84, longitude: 13.29, accuracy: 12 } });
  });

  it('returns the engine value and requests a fresh high-accuracy fix', async () => {
    const value = await captureGps({ geolocation: ok, now: () => 'T' });
    expect(value).toEqual({ status: 'captured', latitude: -8.84, longitude: 13.29, accuracy_m: 12, captured_at: 'T' });
    expect(ok.opts).toMatchObject({ enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  });

  it.each([[1, GPS_ERROR.PERMISSION_DENIED], [2, GPS_ERROR.POSITION_UNAVAILABLE], [3, GPS_ERROR.TIMEOUT], [99, GPS_ERROR.POSITION_UNAVAILABLE]])(
    'maps browser error %i', async (code, expected) => {
      const failing = geo((_s, error) => error({ code }));
      await expect(captureGps({ geolocation: failing })).rejects.toMatchObject({ name: 'GpsError', code: expected });
    },
  );

  it('reports unsupported and insecure contexts', async () => {
    await expect(captureGps({ geolocation: undefined })).rejects.toBeInstanceOf(GpsError);
    await expect(captureGps({ geolocation: undefined })).rejects.toMatchObject({ code: GPS_ERROR.UNSUPPORTED });
    await expect(captureGps({ geolocation: ok, isSecureContext: false })).rejects.toMatchObject({ code: GPS_ERROR.INSECURE_CONTEXT });
  });
});

describe('photo helpers', () => {
  it('validates type and size', () => {
    expect(validateImageFile({ type: 'image/jpeg', size: 1000 })).toEqual({ ok: true });
    expect(validateImageFile({ type: 'application/pdf', size: 1000 })).toEqual({ ok: false, error: 'type' });
    expect(validateImageFile({ type: 'image/png', size: MAX_INPUT_BYTES + 1 })).toEqual({ ok: false, error: 'size' });
    expect(validateImageFile({ type: 'image/png', size: 0 })).toEqual({ ok: false, error: 'size' });
    expect(validateImageFile(null)).toEqual({ ok: false, error: 'type' });
  });

  it('scales the longest edge to 1280 and never upscales', () => {
    expect(computeTargetSize(4000, 3000)).toEqual({ width: 1280, height: 960 });
    expect(computeTargetSize(3000, 4000)).toEqual({ width: 960, height: 1280 });
    expect(computeTargetSize(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('hashes with SHA-256', async () => {
    expect(await sha256Hex(new Blob(['abc']))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('pipeline: decode -> resize -> encode -> hash, with injected codecs', async () => {
    const seen = {};
    const out = await preparePhoto(new File(['x'], 'a.jpg', { type: 'image/jpeg' }), {
      decode: async () => ({ width: 4000, height: 3000, close() { seen.closed = true; } }),
      encode: async (_b, w, h) => { seen.size = [w, h]; return new Blob(['jpegdata'], { type: 'image/jpeg' }); },
    });
    expect(seen).toEqual({ closed: true, size: [1280, 960] });
    expect(out).toMatchObject({ ok: true, mime_type: 'image/jpeg', size_bytes: 8 });
    expect(out.sha256).toHaveLength(64);
    const bad = await preparePhoto(new File(['x'], 'a.pdf', { type: 'application/pdf' }));
    expect(bad).toEqual({ ok: false, error: 'type' });
    expect((await compressImage(new File(['x'], 'a.jpg'), {
      decode: async () => ({ width: 100, height: 50 }), encode: async () => new Blob(['z']),
    })).width).toBe(100);
  });
});
