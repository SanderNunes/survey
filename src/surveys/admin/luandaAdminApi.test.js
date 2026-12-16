import { describe, it, expect, vi } from 'vitest';
import { buildResultEnvelope } from '../engine/resultEnvelope.js';
import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { CUSTOMER_HAPPY, resolveWith } from '../testHelpers.js';
import { createLuandaAdminApi, isListMissing } from './luandaAdminApi.js';

const env = buildResultEnvelope(customerSurveyConfig, resolveWith(customerSurveyConfig, CUSTOMER_HAPPY));
const row = (n) => ({
  Id: n, SurveyId: `s${n}`, PayloadHash: 'h', SurveyType: 'luanda_customer', OwnerId: 'o1', Interviewer: 'Ana',
  StartedAt: '2026-12-15T10:00:00Z', CompletedAt: '2026-12-15T10:05:00Z', ResponsesJson: JSON.stringify(env),
});

function fakeSp({ lists, mode = 'active' }) {
  const state = { mode, updates: [] };
  const query = (rows) => ({ select: () => ({ top: () => (async function* () { yield rows; })() }) });
  const getByTitle = (name) => {
    if (!(name in lists)) { const e = new Error('List does not exist'); e.status = 404; return { items: { select: () => ({ top: () => ({ [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(e) }) }) }) } }; }
    return {
      items: {
        ...query(lists[name]),
        getById: (id) => ({
          update: async (v) => { state.updates.push([id, v]); state.mode = v.Mode; },
          select: () => async () => ({ Mode: state.mode }),
        }),
      },
    };
  };
  return { sp: { web: { lists: { getByTitle } } }, state };
}

describe('luandaAdminApi', () => {
  it('loads both lists, keeps item ids, reports a missing list instead of crashing', async () => {
    const { sp } = fakeSp({ lists: { Luanda_Customer_Survey: [row(1), row(2)] } });
    const data = await createLuandaAdminApi(sp).loadSurveys();
    expect(data.records).toHaveLength(2);
    expect(data.index.s1).toMatchObject({ list: 'Luanda_Customer_Survey', id: 1 });
    expect(data.missing).toEqual(['Luanda_Retail_Survey']);
  });
  it('lists unreadable rows and conflicting duplicate ids', async () => {
    const bad = { ...row(3), ResponsesJson: 'nope' };
    const dup = { ...row(4), SurveyId: 's1', PayloadHash: 'other' };
    const { sp } = fakeSp({ lists: { Luanda_Customer_Survey: [row(1), bad, dup], Luanda_Retail_Survey: [] } });
    const data = await createLuandaAdminApi(sp).loadSurveys();
    expect(data.unreadable).toHaveLength(1);
    expect(data.conflicts).toHaveLength(1);
  });
  it('sets and verifies the campaign mode; rejects invalid modes; fails if not kept', async () => {
    const { sp, state } = fakeSp({ lists: { Luanda_Campaigns: [] } });
    const api = createLuandaAdminApi(sp);
    await expect(api.setCampaignMode(1, 'paused')).resolves.toBe('paused');
    expect(state.updates).toEqual([[1, { Mode: 'paused' }]]);
    await expect(api.setCampaignMode(1, 'bogus')).rejects.toThrow('Invalid mode');
    const stuckSp = { web: { lists: { getByTitle: () => ({ items: { getById: () => ({ update: vi.fn(), select: () => async () => ({ Mode: 'active' }) }) } }) } } };
    await expect(createLuandaAdminApi(stuckSp).setCampaignMode(1, 'paused')).rejects.toThrow('did not keep');
  });
  it('maps unknown stored modes to disabled (fail closed)', async () => {
    const { sp } = fakeSp({ lists: { Luanda_Campaigns: [{ Id: 1, Title: 'x', SurveyType: 'luanda_retail', Mode: 'weird' }] } });
    expect((await createLuandaAdminApi(sp).loadCampaigns()).rows[0].mode).toBe('disabled');
  });
  it('isListMissing', () => {
    expect(isListMissing({ status: 404 })).toBe(true);
    expect(isListMissing(new Error('boom'))).toBe(false);
  });
});
