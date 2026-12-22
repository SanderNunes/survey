import { describe, it, expect, vi } from 'vitest';
import { errorReason, planShortDelete, recycleAll } from './deleteShort.js';
import { shortInterviews } from './shortInterviews.js';
import { createLuandaAdminApi } from './luandaAdminApi.js';

const rec = (survey_id, seconds) => ({
  survey_id, started_at: '2026-12-20T10:00:00Z',
  completed_at: seconds === null ? null : new Date(Date.parse('2026-12-20T10:00:00Z') + seconds * 1000).toISOString(),
});

describe('delete interviews under 3 minutes', () => {
  it('picks only known, non-negative durations below 180 s', () => {
    const picked = shortInterviews([rec('a', 0), rec('b', 179), rec('c', 180), rec('d', -5), rec('e', null)]);
    expect(picked.map((r) => r.survey_id)).toEqual(['a', 'b']);
  });

  it('holds back interviews whose copies differ', () => {
    const plan = planShortDelete({ records: [rec('a', 10), rec('b', 10)], conflicts: [{ survey_id: 'b' }], index: { a: {}, b: {} } });
    expect(plan.targets.map((r) => r.survey_id)).toEqual(['a']);
    expect(plan.skipped.map((r) => r.survey_id)).toEqual(['b']);
  });

  it('carries on after a failure', async () => {
    const api = { recycleSurvey: vi.fn().mockRejectedValueOnce(new Error('403')).mockResolvedValue() };
    const out = await recycleAll(api, [rec('a', 1), rec('b', 1)], { a: { list: 'L', ids: [1] }, b: { list: 'L', ids: [2, 3] } });
    expect(out).toEqual({ deleted: 1, failed: 1 });
    expect(api.recycleSurvey).toHaveBeenLastCalledWith('L', [2, 3]);
  });

  it('reports progress in order, with the error of a failure', async () => {
    const boom = Object.assign(new Error('no'), { status: 403 });
    const api = { recycleSurvey: vi.fn().mockResolvedValueOnce().mockRejectedValueOnce(boom) };
    const seen = [];
    await recycleAll(api, [rec('a', 1), rec('b', 1)], { a: { list: 'L', ids: [1] }, b: { list: 'L', ids: [2] } }, (...e) => seen.push(e));
    expect(seen).toEqual([['a', 'deleting'], ['a', 'deleted'], ['b', 'deleting'], ['b', 'failed', boom]]);
  });

  it('explains known SharePoint statuses and keeps other messages short', () => {
    expect([401, 403, 404, 429].map((status) => errorReason({ status }).key)).toEqual(['noPermission', 'noPermission', 'notFound', 'busy']);
    expect(errorReason(new Error('Failed to fetch'))).toEqual({ text: 'Failed to fetch' });
    expect(errorReason(new Error('x'.repeat(500))).text).toHaveLength(201);
    expect(errorReason(undefined)).toEqual({ key: 'unknown' });
  });

  it('recycles every copy of an interview, never deleting permanently', async () => {
    const recycled = [];
    const sp = { web: { lists: { getByTitle: () => ({ items: { getById: (id) => ({ recycle: async () => { recycled.push(id); } }) } }) } } };
    await createLuandaAdminApi(sp).recycleSurvey('L', [4, 7]);
    expect(recycled).toEqual([4, 7]);
  });
});
