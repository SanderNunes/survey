import { describe, it, expect } from 'vitest';
import { activityMatrix, byInterviewer, chartForMetric, composition, durationBins, flagCounts, gpsAccuracyBins, histogram, likertSegments, perDayBySurvey, toSlices } from './chartData.js';
import { colorFor, NEUTRAL, OPERATOR_COLOR } from './palette.js';

const row = (code, count, extra = {}) => ({ code, label: code, count, pct: count * 10, ids: [code], ...extra });
describe('chart choice', () => {
  it('multiple choice is never a donut', () => {
    expect(chartForMetric({ kind: 'multi', rows: [row('a', 1)] })).toBe('bar');
  });
  it('single choice: donut when few categories, bar when many; likert; numeric; empty', () => {
    expect(chartForMetric({ kind: 'single', rows: [row('a', 1), row('b', 1)] })).toBe('donut');
    expect(chartForMetric({ kind: 'single', rows: Array.from({ length: 6 }, (_, i) => row(String(i), 1)) })).toBe('bar');
    expect(chartForMetric({ kind: 'rank', rows: [row('a', 1)] })).toBe('donut');
    expect(chartForMetric({ kind: 'likert', rows: [row('1', 1)] })).toBe('likert');
    expect(chartForMetric({ kind: 'num', answered: 3 })).toBe('histogram');
    expect(chartForMetric({ kind: 'num', answered: 0 })).toBe('empty');
    expect(chartForMetric({ kind: 'single', rows: [] })).toBe('empty');
  });
});
describe('slices and colours', () => {
  it('slices keep ids and the answered base; operator colours are stable', () => {
    const s = toSlices({ rows: [row('AFRICELL', 2, { nonOperator: false }), row('NONE', 1, { nonOperator: true })], answered: 3 });
    expect(s[0]).toMatchObject({ key: 'AFRICELL', value: 2, base: 3, ids: ['AFRICELL'] });
    expect(colorFor(s[0], 4)).toBe(OPERATOR_COLOR.AFRICELL);
    expect(colorFor(s[0], 0)).toBe(OPERATOR_COLOR.AFRICELL); // not repainted by position
    expect(colorFor(s[1], 0)).toBe(NEUTRAL);
  });
  it('likert always yields five ordered segments', () => {
    const seg = likertSegments({ rows: [row('4', 2), row('2', 1)], answered: 3 });
    expect(seg.map((x) => x.key)).toEqual(['1', '2', '3', '4', '5']);
    expect(seg.map((x) => x.value)).toEqual([0, 1, 0, 2, 0]);
  });
});
describe('histograms', () => {
  it('bins by edges, open last bin, unknown excluded and counted (not zero)', () => {
    const h = histogram([0, 119, 120, 700, NaN], [0, 120, 240], (a, b) => `${a}-${b}`);
    expect(h.bins.map((b) => b.count)).toEqual([2, 1, 1]);
    expect(h.unknown).toBe(1);
    expect(h.total).toBe(4);
  });
  it('durations ignore invalid timestamps; GPS only for retail, no-GPS counted', () => {
    const rec = (s, e) => ({ started_at: s, completed_at: e, survey_type: 'luanda_customer', envelope: { answers: [] } });
    const d = durationBins([rec('2026-12-15T10:00:00Z', '2026-12-15T10:01:00Z'), rec('bad', 'x'), rec('2026-12-15T10:00:00Z', '2026-12-15T10:12:00Z')]);
    expect(d.bins[0].count).toBe(1);
    expect(d.bins.at(-1).count).toBe(1);
    expect(d.unknown).toBe(1);
    const retail = (g) => ({ survey_type: 'luanda_retail', envelope: { answers: g ? [{ id: 'gps', answer: g }] : [] } });
    const g = gpsAccuracyBins([retail({ status: 'captured', accuracy_m: 12 }), retail({ status: 'captured', accuracy_m: 60 }), retail(null), { survey_type: 'luanda_customer', envelope: { answers: [] } }]);
    expect(g).toMatchObject({ total: 2, noGps: 1, retailCount: 3 });
    expect(g.bins.find((b) => b.from === 10).count).toBe(1);
    expect(g.bins.find((b) => b.from === 50).count).toBe(1);
  });
});
describe('activity and series (Angola time)', () => {
  it('heatmap buckets by Luanda weekday and hour; invalid excluded', () => {
    // 2026-12-14 is a Monday. 23:30Z Sunday 13th = 00:30 Monday in Luanda.
    const r = (iso, id) => ({ survey_id: id, completed_at: iso });
    const a = activityMatrix([r('2026-12-13T23:30:00Z', 'a'), r('2026-12-14T09:10:00Z', 'b'), r('nope', 'c')]);
    expect(a.matrix[0][0]).toBe(1);
    expect(a.matrix[0][10]).toBe(1);
    expect(a.ids[0][0]).toEqual(['a']);
    expect(a.invalid).toBe(1);
    expect(a.max).toBe(1);
  });
  it('per day split by survey and per interviewer', () => {
    const now = new Date('2026-12-16T12:00:00Z');
    const mk = (id, type, iso, owner = 'o1') => ({ survey_id: id, survey_type: type, completed_at: iso, owner_id: owner, interviewer: owner });
    const rs = [mk('a', 'luanda_customer', '2026-12-16T09:00:00Z'), mk('b', 'luanda_retail', '2026-12-16T10:00:00Z', 'o2'), mk('c', 'luanda_customer', '2026-12-16T11:00:00Z')];
    const d = perDayBySurvey(rs, 3, now);
    expect(d.at(-1)).toMatchObject({ customer: 2, retail: 1 });
    expect(byInterviewer(rs)[0]).toMatchObject({ owner_id: 'o1', customer: 2, retail: 0, total: 2 });
  });
  it('flag counts are per interview, composition partitions the dataset', () => {
    const rs = [{ survey_id: 'a' }, { survey_id: 'b' }, { survey_id: 'c' }];
    const flags = new Map([['a', [{ code: 'x' }, { code: 'x' }, { code: 'y' }]], ['b', [{ code: 'x' }]], ['c', []]]);
    expect(Object.fromEntries(flagCounts(rs, flags))).toEqual({ x: 2, y: 1 });
    expect(composition(rs, flags)).toMatchObject({ total: 3, flagged: 2, clean: 1, cleanIds: ['c'] });
  });
});
