import { describe, expect, it } from 'vitest';
import { aggregateMine, municipalityOf } from './mySurveyStats.js';

const now = new Date('2026-12-16T10:00:00Z');
const r = (id, at, m) => ({ survey_id: id, completed_at: at, municipality: m });

describe('aggregateMine', () => {
  it('counts synced and unsynced, de-dupes by survey_id, splits by municipality', () => {
    const out = aggregateMine({
      synced: [r('a', '2026-12-16T08:00:00Z', 'Belas'), r('b', '2026-12-10T08:00:00Z', 'Viana')],
      local: [r('a', '2026-12-16T08:00:00Z', 'Belas'), r('c', '2026-12-16T09:00:00Z', 'Belas')],
      now,
    });
    expect(out).toMatchObject({ total: 3, today: 2, sharePoint: 2, localUnsynced: 1 });
    expect(out.municipalities).toEqual({ Belas: 2, Viana: 1 });
  });
  it('is zero when empty and labels unknown municipality', () => {
    expect(aggregateMine({ now }).total).toBe(0);
    expect(aggregateMine({ local: [r('x', '2026-12-16T09:00:00Z', null)], now }).municipalities).toEqual({ '–': 1 });
  });
});

describe('municipalityOf', () => {
  it('reads the label', () => {
    expect(municipalityOf({ answers: [{ template_id: 'municipality', answer: { label: 'Cazenga' } }] })).toBe('Cazenga');
    expect(municipalityOf({ answers: [] })).toBeNull();
  });
});
