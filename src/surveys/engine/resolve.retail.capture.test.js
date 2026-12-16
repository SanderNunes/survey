import { describe, expect, it } from 'vitest';
import { retailSurveyConfig as cfg } from '@/config/luandaRetailSurvey';
import { buildReviewModel } from '../wizard/navigation.js';
import { PHOTO_VALUE, RETAIL_HAPPY, resolveWith } from '../testHelpers.js';

const fix = (accuracy_m) => ({
  status: 'captured', latitude: -8.84, longitude: 13.29, accuracy_m, captured_at: '2026-12-15T10:00:00Z',
});
const gpsErrors = (r) => r.errors.filter((e) => e.id === 'gps').map((e) => e.code);
const gpsWarnings = (r) => r.warnings.filter((w) => w.code === 'gps_accuracy_warning');

describe('GPS accuracy policy (D7 pilot defaults 25 / 50 m)', () => {
  it('accepts <=25 m, warns 26-50 m, requires recapture above 50 m', () => {
    for (const [acc, errors, warn] of [[0, [], 0], [25, [], 0], [26, [], 1], [50, [], 1], [51, ['gps_low_accuracy'], 0], [300, ['gps_low_accuracy'], 0]]) {
      const r = resolveWith(cfg, { gps: fix(acc) });
      expect(gpsErrors(r), `acc ${acc}`).toEqual(errors);
      expect(gpsWarnings(r), `acc ${acc}`).toHaveLength(warn);
    }
  });

  it('a low-accuracy fix blocks completion; a warning does not', () => {
    expect(resolveWith(cfg, { ...RETAIL_HAPPY, gps: fix(80) }).complete).toBe(false);
    const warned = resolveWith(cfg, { ...RETAIL_HAPPY, gps: fix(40) });
    expect(warned.complete).toBe(true);
    expect(gpsWarnings(warned)).toHaveLength(1);
  });

  it('exceptions stay rejected while D7 is pending', () => {
    expect(cfg.gpsExceptionsAllowed).toBe(false);
    const r = resolveWith(cfg, { gps: { status: 'exception', exception_reason: 'sem sinal' } });
    expect(gpsErrors(r)).toEqual(['gps_exception_not_allowed']);
  });
});

describe('photo value shape', () => {
  const photoErrors = (value) =>
    resolveWith(cfg, { branding_photo: value }).errors.filter((e) => e.id === 'branding_photo').map((e) => e.code);

  it('requires id, mime type, size and sha256', () => {
    expect(photoErrors(PHOTO_VALUE)).toEqual([]);
    expect(photoErrors({})).toEqual(['photo_missing']);
    expect(photoErrors({ attachment_id: 'x' })).toEqual(['photo_invalid']);
    expect(photoErrors({ ...PHOTO_VALUE, size_bytes: 0 })).toEqual(['photo_invalid']);
    expect(photoErrors({ ...PHOTO_VALUE, sha256: '' })).toEqual(['photo_invalid']);
  });
});

describe('UI hints pass through to resolved questions', () => {
  it('exposes inputMode, placeholder, unit and limits', () => {
    const r = resolveWith(cfg, { sim_operators: ['AFRICELL'] });
    const price = r.questions.find((q) => q.id === 'sim_price:AFRICELL');
    expect(price).toMatchObject({ unit: 'Kz', inputMode: 'numeric', min: 0, max: 100000, integer: true });
    const phone = r.questions.find((q) => q.id === 'seller_phone');
    expect(phone).toMatchObject({ inputMode: 'tel', placeholder: '9XXXXXXXX', maxLength: 9 });
  });
});

describe('review display of NUM, GRID, GPS and PHOTO', () => {
  const items = Object.fromEntries(
    buildReviewModel(cfg, resolveWith(cfg, RETAIL_HAPPY)).sections.flatMap((s) => s.items).map((i) => [i.id, i]),
  );

  it('formats each type for humans (no [object Object])', () => {
    expect(items['sim_price:AFRICELL'].display).toBe('0 Kz');
    expect(items.gps.display).toBe('-8.8400, 13.2900 (±12 m)');
    expect(items.branding_photo.display).toBe('Fotografia anexada');
    const grid = items['daily_sales:AFRICELL'].display;
    expect(grid).toContain('Recargas electrónicas (EVC): Menos de 5.000 Kz');
    expect(grid).toContain('Cartões SIM vendidos por dia: 3');
    expect(grid.split('\n')).toHaveLength(3);
    for (const i of Object.values(items)) expect(String(i.display)).not.toContain('[object');
  });
});
