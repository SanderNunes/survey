import { describe, it, expect } from 'vitest';
import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';
import { buildResultEnvelope } from '../engine/resultEnvelope.js';
import { CUSTOMER_HAPPY, RETAIL_HAPPY, resolveWith } from '../testHelpers.js';
import { computeFlags } from '../quality/indicators.js';
import { EMPTY_FILTERS, applyFilters } from './filters.js';
import { fieldTeamRows } from './fieldTeam.js';
import { isLateSync, syncLagMinutes } from './syncInfo.js';
import { createLuandaAdminApi } from './luandaAdminApi.js';

const cEnv = buildResultEnvelope(customerSurveyConfig, resolveWith(customerSurveyConfig, CUSTOMER_HAPPY));
const rEnv = buildResultEnvelope(retailSurveyConfig, resolveWith(retailSurveyConfig, RETAIL_HAPPY));
const rec = (id, o = {}) => ({
  survey_id: id, survey_type: 'luanda_customer', owner_id: 'o1', interviewer: 'Ana',
  started_at: '2026-12-15T10:00:00Z', completed_at: '2026-12-15T10:10:00Z', envelope: cEnv, ...o,
});

describe('quality flags use the complete dataset', () => {
  it('filtering cannot hide a duplicate: both retail records stay flagged', () => {
    const a = rec('a', { survey_type: 'luanda_retail', envelope: rEnv, owner_id: 'o1' });
    const b = rec('b', { survey_type: 'luanda_retail', envelope: rEnv, owner_id: 'o2', interviewer: 'Rui' });
    const flagsAll = computeFlags([a, b]);
    expect(flagsAll.get('a').some((f) => f.code === 'possible_duplicate_phone')).toBe(true);
    const shown = applyFilters([a, b], { ...EMPTY_FILTERS, interviewer: 'o1' }, { flags: flagsAll });
    expect(shown.map((r) => r.survey_id)).toEqual(['a']);
    expect(flagsAll.get('a').some((f) => f.code === 'possible_duplicate_phone')).toBe(true); // still there
    // computing on the filtered subset alone would lose it:
    expect(computeFlags(shown).get('a').some((f) => f.code === 'possible_duplicate_phone')).toBe(false);
  });
  it('GPS and photo flags never apply to customer interviews', () => {
    const codes = (computeFlags([rec('c')]).get('c') ?? []).map((f) => f.code);
    for (const c of ['gps_missing', 'gps_low_accuracy', 'gps_accuracy_warning', 'photo_missing']) expect(codes).not.toContain(c);
  });
});

describe('fieldTeamRows', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  it('groups by owner id, counts unique flagged interviews, uses Luanda days', () => {
    const rows = [
      rec('a', { interviewer: 'Ana', completed_at: '2026-12-15T23:30:00Z' }), // 00:30 on the 16th in Luanda
      rec('b', { interviewer: 'Ana B.', completed_at: '2026-12-15T09:00:00Z' }),
      rec('c', { owner_id: 'o2', interviewer: 'Rui' }),
    ];
    const flags = new Map([['a', [{ code: 'x' }, { code: 'y' }]], ['b', []], ['c', []]]);
    const t = fieldTeamRows(rows, flags, now);
    const o1 = t.find((r) => r.owner_id === 'o1');
    expect(o1.interviews).toBe(2);
    expect(o1.today).toBe(1);
    expect(o1.activeDays).toBe(2);
    expect(o1.flaggedInterviews).toBe(1); // two flags on one interview = 1
    expect(o1.flaggedPct).toBe(50);
    expect(o1.name).toBe('Ana'); // latest non-empty name
    expect(t).toHaveLength(2);
  });
  it('empty input and unknown duration stay unknown, not zero', () => {
    expect(fieldTeamRows([], new Map(), now)).toEqual([]);
    const r = fieldTeamRows([rec('a', { started_at: 'bad' })], new Map(), now)[0];
    expect(r.medianDurationS).toBeNull();
  });
});

describe('sync lag (inferred offline)', () => {
  it('flags only gaps above 15 minutes; unknown is not zero', () => {
    expect(syncLagMinutes(rec('a', { created_at: '2026-12-15T10:12:00Z' }))).toBe(2);
    expect(isLateSync(rec('a', { created_at: '2026-12-15T10:12:00Z' }))).toBe(false);
    expect(isLateSync(rec('a', { created_at: '2026-12-15T12:00:00Z' }))).toBe(true);
    expect(syncLagMinutes(rec('a'))).toBeNull();
    expect(isLateSync(rec('a'))).toBe(false);
  });
});

describe('partial failure', () => {
  it('one failing list does not discard the other', async () => {
    const lists = {
      Luanda_Customer_Survey: { items: { select: () => ({ top: () => ({ [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new Error('503')) }) }) }) } },
      Luanda_Retail_Survey: { items: { select: () => ({ top: () => (async function* () { yield []; })() }) } },
    };
    const sp = { web: { lists: { getByTitle: (n) => lists[n] } } };
    const data = await createLuandaAdminApi(sp).loadSurveys();
    expect(data.failed).toEqual(['Luanda_Customer_Survey']);
    expect(data.records).toEqual([]);
    expect(data.missing).toEqual([]);
  });
});
