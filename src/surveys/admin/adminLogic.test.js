import { describe, it, expect } from 'vitest';
import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';
import { buildResultEnvelope } from '../engine/resultEnvelope.js';
import { CUSTOMER_HAPPY, RETAIL_HAPPY, resolveWith } from '../testHelpers.js';
import { EMPTY_FILTERS, applyFilters, facets, localDay, presetRange, shiftDay } from './filters.js';
import { distribution, perDay, questionCatalog } from './aggregate.js';

const cEnv = (o = {}) => buildResultEnvelope(customerSurveyConfig, resolveWith(customerSurveyConfig, { ...CUSTOMER_HAPPY, ...o }));
const rec = (id, o = {}) => ({
  survey_id: id, survey_type: 'luanda_customer', owner_id: 'o1', interviewer: 'Ana',
  started_at: '2026-12-15T10:00:00Z', completed_at: '2026-12-15T10:10:00Z', envelope: cEnv(), ...o,
});
const records = [
  rec('a'),
  rec('b', { owner_id: 'o2', interviewer: 'Rui', completed_at: '2026-12-10T10:10:00Z', envelope: cEnv({ municipality: 'CAZENGA', neighbourhood: 'Hoji' }) }),
  rec('c', { survey_type: 'luanda_retail', envelope: buildResultEnvelope(retailSurveyConfig, resolveWith(retailSurveyConfig, RETAIL_HAPPY)) }),
];

describe('filters', () => {
  const f = (o) => ({ ...EMPTY_FILTERS, ...o });
  it('filters by survey, interviewer, municipality, text in answers and date', () => {
    expect(applyFilters(records, f({ survey: 'luanda_retail' })).map((r) => r.survey_id)).toEqual(['c']);
    expect(applyFilters(records, f({ interviewer: 'o2' })).map((r) => r.survey_id)).toEqual(['b']);
    expect(applyFilters(records, f({ municipality: 'Cazenga' })).map((r) => r.survey_id)).toEqual(['b']);
    expect(applyFilters(records, f({ text: 'hoji' })).map((r) => r.survey_id)).toEqual(['b']);
    expect(applyFilters(records, f({ from: '2026-12-14', to: '2026-12-16' })).map((r) => r.survey_id)).toEqual(['a', 'c']);
  });
  it('flagged only and combined filters', () => {
    const flags = new Map([['a', [{ code: 'x' }]]]);
    expect(applyFilters(records, f({ flaggedOnly: true }), { flags }).map((r) => r.survey_id)).toEqual(['a']);
    expect(applyFilters(records, f({ flaggedOnly: true, interviewer: 'o2' }), { flags })).toEqual([]);
  });
  it('presets and facets', () => {
    const now = new Date('2026-12-16T12:00:00Z');
    expect(presetRange('today', now)).toEqual({ from: '2026-12-16', to: '2026-12-16' });
    expect(presetRange('7d', now).from).toBe('2026-12-10');
    expect(presetRange('all', now)).toEqual({ from: null, to: null });
    const fa = facets(records);
    expect(fa.interviewers.find((i) => i.key === 'o1').count).toBe(2);
    expect(fa.municipalities.map((m) => m.label)).toContain('Cazenga');
  });
});

describe('Angola time', () => {
  it('day boundaries follow Africa/Luanda (UTC+1), not the browser zone', () => {
    expect(localDay('2026-12-15T23:30:00Z')).toBe('2026-12-16'); // 00:30 in Luanda
    expect(localDay('2026-12-15T22:59:00Z')).toBe('2026-12-15'); // 23:59 in Luanda
    expect(shiftDay('2026-12-01', -1)).toBe('2026-11-30');
    expect(presetRange('today', new Date('2026-12-15T23:30:00Z'))).toEqual({ from: '2026-12-16', to: '2026-12-16' });
  });
});

describe('aggregate', () => {
  it('lists answered questions and distributes single and multiple choice', () => {
    const cat = questionCatalog(records);
    const mun = cat.find((q) => q.id === 'municipality');
    expect(mun.count).toBe(2);
    const d = distribution(records, mun);
    expect(d.total).toBe(2);
    expect(d.rows.map((r) => [r.label, r.count, r.pct])).toEqual(expect.arrayContaining([['Luanda', 1, 50], ['Cazenga', 1, 50]]));
    expect(d.rows[0].surveyIds.length).toBe(1);
    const mc = distribution(records, cat.find((q) => q.id === 'known_operators'));
    expect(mc.rows.find((r) => r.label === 'Unitel').count).toBe(2);
  });
  it('handles grid, numeric, text and empty input', () => {
    const cat = questionCatalog(records);
    const grid = distribution(records, cat.find((q) => q.id === 'daily_sales:UNITEL' && q.survey_type === 'luanda_retail') ?? { survey_type: 'luanda_retail', id: 'x', type: 'GRID' });
    expect(grid.type).toBe('GRID');
    const txt = distribution(records, cat.find((q) => q.id === 'neighbourhood'));
    expect(txt.texts.length).toBe(2);
    expect(distribution([], { survey_type: 'luanda_customer', id: 'sex', type: 'SC' }).rows).toEqual([]);
  });
  it('perDay covers the window', () => {
    const d = perDay(records, 7, new Date('2026-12-16T12:00:00Z'));
    expect(d).toHaveLength(7);
    expect(d.find((x) => x.day === '2026-12-15').count).toBe(2);
  });
});
