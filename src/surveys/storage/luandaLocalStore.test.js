import { describe, expect, it } from 'vitest';
import { customerSurveyConfig as cfg } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';
import { defineSurvey } from '../engine/checkConfig.js';
import { COMPLETED_NOT_SYNCED, StorageError, createLuandaStore } from './luandaLocalStore.js';

class FakeStorage {
  constructor() { this.map = new Map(); this.calls = []; }
  get length() { return this.map.size; }
  key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.calls.push(['set', k]); this.map.set(k, String(v)); }
  removeItem(k) { this.calls.push(['remove', k]); this.map.delete(k); }
}

const A = { ownerId: 'oid-a', tenantId: 'tenant-1' };
const B = { ownerId: 'oid-b', tenantId: 'tenant-1' };
const state = { answers: { sex: 'M' }, other: {}, bindings: {} };
const base = { surveyId: 'sid-1', startedAt: '2026-12-15T10:00:00Z', state };

describe('luandaLocalStore', () => {
  it('round-trips a draft and keeps survey_id stable', () => {
    const store = createLuandaStore(new FakeStorage());
    store.saveDraft(A, cfg, base);
    store.saveDraft(A, cfg, { ...base, state: { ...state, answers: { sex: 'F' } } });
    const loaded = store.loadDraft(A, cfg);
    expect(loaded.status).toBe('ok');
    expect(loaded.draft.survey_id).toBe('sid-1');
    expect(loaded.draft.state.answers.sex).toBe('F');
    expect(loaded.draft.owner_id).toBe('oid-a');
  });

  it('returns none when there is no draft', () => {
    expect(createLuandaStore(new FakeStorage()).loadDraft(A, cfg)).toEqual({ status: 'none' });
  });

  it('isolates owners: B never sees A\'s draft or completed list', () => {
    const store = createLuandaStore(new FakeStorage());
    store.saveDraft(A, cfg, base);
    store.saveCompleted(A, cfg, { ...base, envelope: {}, completedAt: 't' });
    expect(store.loadDraft(B, cfg).status).toBe('none');
    expect(store.listCompleted(B, cfg.type)).toEqual([]);
    expect(store.listCompleted(A, cfg.type)).toHaveLength(1);
  });

  it('rejects a draft record whose embedded owner does not match its key', () => {
    const storage = new FakeStorage();
    const store = createLuandaStore(storage);
    store.saveDraft(A, cfg, base);
    const key = [...storage.map.keys()][0];
    const forged = JSON.parse(storage.map.get(key));
    forged.owner_id = 'someone-else';
    storage.map.set(key, JSON.stringify(forged));
    expect(store.loadDraft(A, cfg).status).toBe('none');
  });

  it('countOtherOwners counts keys of other accounts without reading them', () => {
    const storage = new FakeStorage();
    const store = createLuandaStore(storage);
    store.saveDraft(A, cfg, base);
    store.saveCompleted(A, cfg, { ...base, surveyId: 's2', envelope: {}, completedAt: 't' });
    store.saveCompleted(A, retailSurveyConfig, { ...base, surveyId: 's3', envelope: {}, completedAt: 't' });
    // corrupt A's content: counting for B must not need to parse it
    for (const [k] of storage.map) storage.map.set(k, '{not json');
    expect(store.countOtherOwners(B, cfg.type)).toBe(2); // A's customer draft + completed
    expect(store.countOtherOwners(A, cfg.type)).toBe(0);
  });

  it('flags version and schema mismatches as incompatible, never as ok', () => {
    const store = createLuandaStore(new FakeStorage());
    store.saveDraft(A, cfg, base);
    const v2 = defineSurvey({ ...cfg, version: 2, questions: cfg.questions });
    const res = store.loadDraft(A, v2);
    expect(res.status).toBe('incompatible');
    expect(res.reason).toBe('survey_version_mismatch');
    expect(res.draft.survey_id).toBe('sid-1'); // data is kept, caller decides
  });

  it('completed records are marked not synced and idempotent per survey_id', () => {
    const store = createLuandaStore(new FakeStorage());
    store.saveCompleted(A, cfg, { ...base, envelope: { a: 1 }, completedAt: 't1' });
    store.saveCompleted(A, cfg, { ...base, envelope: { a: 1 }, completedAt: 't1' });
    const list = store.listCompleted(A, cfg.type);
    expect(list).toHaveLength(1);
    expect(list[0].status).toBe(COMPLETED_NOT_SYNCED);
    expect(list[0].survey_id).toBe('sid-1');
  });

  it('never removes anything except an explicit clearDraft', () => {
    const storage = new FakeStorage();
    const store = createLuandaStore(storage);
    store.saveDraft(A, cfg, base);
    store.saveCompleted(A, cfg, { ...base, envelope: {}, completedAt: 't' });
    store.loadDraft(A, cfg); store.listCompleted(A, cfg.type); store.countOtherOwners(B, cfg.type);
    store.loadDraft(B, cfg); // another account signs in
    expect(storage.calls.filter(([op]) => op === 'remove')).toEqual([]);
    store.clearDraft(A, cfg.type);
    expect(storage.calls.filter(([op]) => op === 'remove')).toHaveLength(1);
    expect(store.listCompleted(A, cfg.type)).toHaveLength(1); // completed untouched
  });

  it('maps quota errors to a Portuguese StorageError', () => {
    const storage = new FakeStorage();
    storage.setItem = () => { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; };
    const store = createLuandaStore(storage);
    expect(() => store.saveDraft(A, cfg, base)).toThrow(StorageError);
    expect(() => store.saveDraft(A, cfg, base)).toThrow(/espaço/);
  });

  it('requires an identified owner', () => {
    const store = createLuandaStore(new FakeStorage());
    expect(() => store.loadDraft({}, cfg)).toThrow(StorageError);
  });
});
