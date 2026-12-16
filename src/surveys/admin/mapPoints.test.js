import { describe, expect, it } from 'vitest';
import { buildMapPoints } from './mapPoints.js';

const rec = (id, gps, outlet, extra = {}) => ({
  survey_id: id, survey_type: 'luanda_retail', interviewer: 'Ana', completed_at: '2026-12-16T10:00:00Z',
  envelope: {
    answers: [
      { id: 'gps', type: 'GPS', answer: gps },
      ...(outlet ? [{ id: 'outlet_type', type: 'SC', answer: outlet }] : []),
      { id: 'seller_municipality', type: 'SC', answer: { code: 'V', label: 'Viana' } },
      { id: 'seller_phone', type: 'TXT', answer: '912345678' },
      { id: 'branding', type: 'MC', answer: [{ code: 'A', label: 'Africell' }] },
    ],
  },
  ...extra,
});
const ok = { status: 'captured', latitude: -8.9, longitude: 13.2, accuracy_m: 12 };

describe('buildMapPoints', () => {
  it('keeps captured retail fixes, counts the rest as skipped', () => {
    const out = buildMapPoints([
      rec('a', ok, { code: 'SHOP', label: 'Loja' }),
      rec('b', { status: 'denied' }, { code: 'SHOP', label: 'Loja' }),
      rec('c', { status: 'captured', latitude: 'x', longitude: 13 }, null),
      { ...rec('d', ok, null), survey_type: 'luanda_customer' },
    ]);
    expect(out.points.map((p) => p.survey_id)).toEqual(['a']);
    expect(out.skipped).toBe(2);
  });
  it('groups by outlet type and municipality, flags low accuracy', () => {
    const out = buildMapPoints([
      rec('a', ok, { code: 'SHOP', label: 'Loja' }),
      rec('b', { ...ok, accuracy_m: 80 }, { code: 'KIOSK', label: 'Quiosque' }),
      rec('c', ok, { code: 'SHOP', label: 'Loja' }),
    ]);
    expect(out.types[0]).toMatchObject({ code: 'SHOP', count: 2 });
    expect(out.byMunicipality[0]).toMatchObject({ municipality: 'Viana', total: 3, byType: { SHOP: 2, KIOSK: 1 } });
    expect(out.points.find((p) => p.survey_id === 'b').lowAccuracy).toBe(true);
    expect(out.points[0].brands).toEqual(['Africell']);
  });
  it('never carries the seller phone', () => {
    const out = buildMapPoints([rec('a', ok, { code: 'SHOP', label: 'Loja' })]);
    const { record, ...plain } = out.points[0]; // eslint-disable-line no-unused-vars
    expect(JSON.stringify(plain)).not.toContain('912345678');
  });
});
