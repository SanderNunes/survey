import { describe, expect, it } from 'vitest';
import { accuracyBand, buildMapPoints, filterPoints, operatorsSeen, summarizePoints } from './mapPoints.js';

const rec = (id, gps, extra = {}) => ({
  survey_id: id, survey_type: 'luanda_retail', interviewer: 'Ana', completed_at: '2026-12-16T10:00:00Z',
  envelope: { answers: [
    ...(gps ? [{ id: 'gps', type: 'GPS', answer: gps }] : []),
    { id: 'outlet_type', type: 'SC', answer: { code: 'SHOP', label: 'Loja' } },
    { id: 'seller_municipality', type: 'SC', answer: { code: 'V', label: 'Viana' } },
    { id: 'seller_phone', type: 'TXT', answer: '912345678' },
    { id: 'branding', type: 'MC', answer: extra.brands ?? [{ code: 'AFRICELL', label: 'Africell' }] },
  ] },
  ...(extra.survey_type ? { survey_type: extra.survey_type } : {}),
});
const ok = (acc = 12) => ({ status: 'captured', latitude: -8.9, longitude: 13.2, accuracy_m: acc });

describe('accuracyBand', () => {
  it('uses the configured thresholds and unknown for missing', () => {
    expect(accuracyBand(20)).toBe('high');
    expect(accuracyBand(20.1)).toBe('moderate');
    expect(accuracyBand(50)).toBe('moderate');
    expect(accuracyBand(51)).toBe('low');
    expect(accuracyBand(NaN)).toBe('unknown');
  });
});

describe('buildMapPoints', () => {
  it('separates mapped, invalid and missing fixes; customer without GPS is not capable', () => {
    const b = buildMapPoints([
      rec('a', ok()), rec('b', { status: 'denied' }), rec('c', { status: 'captured', latitude: 'x', longitude: 1 }),
      rec('d', ok(), { survey_type: 'luanda_customer' }), rec('e', null, { survey_type: 'luanda_customer' }),
    ]);
    expect(b.points.map((p) => p.survey_id)).toEqual(['a', 'd']);
    expect(b).toMatchObject({ total: 5, gpsCapable: 4, invalid: 1, withoutFix: 1 });
  });
  it('keeps unknown accuracy as null and never carries the phone', () => {
    const b = buildMapPoints([rec('a', { status: 'captured', latitude: -8.9, longitude: 13.2 })]);
    expect(b.points[0].accuracy_m).toBeNull();
    expect(b.points[0].accuracyBand).toBe('unknown');
    const { record, ...plain } = b.points[0]; // eslint-disable-line no-unused-vars
    expect(JSON.stringify(plain)).not.toContain('912345678');
  });
  it('ignores NONE as an operator and lists brands', () => {
    const b = buildMapPoints([rec('a', ok(), { brands: [{ code: 'UNITEL', label: 'Unitel' }, { code: 'NONE', label: 'Nenhuma' }] })]);
    expect(b.points[0].operators).toEqual(['UNITEL']);
  });
});

describe('filterPoints / summarizePoints', () => {
  const built = buildMapPoints([
    rec('a', ok(10)), rec('b', ok(80), { brands: [{ code: 'UNITEL', label: 'Unitel' }, { code: 'AFRICELL', label: 'Africell' }] }),
    rec('c', { status: 'denied' }),
  ]);
  it('filters by operator, band and photo', () => {
    expect(filterPoints(built.points, { operators: ['UNITEL'] }).map((p) => p.survey_id)).toEqual(['b']);
    expect(filterPoints(built.points, { band: 'low' }).map((p) => p.survey_id)).toEqual(['b']);
    expect(filterPoints(built.points, { photo: 'with' }, { a: { photoName: 'x.jpg' } }).map((p) => p.survey_id)).toEqual(['a']);
    expect(operatorsSeen(built.points)[0]).toEqual({ code: 'AFRICELL', count: 2 });
  });
  it('summarises with coverage and handles zero denominators', () => {
    expect(summarizePoints(built.points, built)).toMatchObject({ mapped: 2, total: 3, retail: 2, customer: 0, municipalities: 1, coverage: 66.7, avgAccuracy: 45 });
    const empty = buildMapPoints([]);
    expect(summarizePoints([], empty)).toMatchObject({ mapped: 0, coverage: null, avgAccuracy: null });
  });
});
