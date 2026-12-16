import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { customerSurveyConfig as customer } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig as retail } from '@/config/luandaRetailSurvey';
import { buildResultEnvelope } from '../engine/resultEnvelope.js';
import { resolveQuestions } from '../engine/resolveQuestions.js';
import { CUSTOMER_HAPPY, PHOTO_VALUE, RETAIL_HAPPY } from '../testHelpers.js';
import { toSharePointFields } from './luandaSurveyMapper.js';
import { createLuandaLists, ProvisioningRefused } from './provisioning.js';
import { buildSchema, MAX_INTERNAL_NAME } from './schema.js';

const run = (cfg, answers) => {
  const r = resolveQuestions(cfg, { answers });
  return buildResultEnvelope(cfg, r, { now: '2026-12-15T09:10:00Z' });
};
const record = (cfg) => ({
  survey_id: 'sid', payload_hash: 'h'.repeat(64), survey_type: cfg.type, survey_version: 1, schema_version: 1,
  owner_id: 'oid', interviewer: 'Ana', started_at: '2026-12-15T09:00:00Z', completed_at: '2026-12-15T09:10:00Z',
  campaign_id: 'c1', collected_while_mode_unknown: false,
});

describe.each([[customer], [retail]])('schema for %s', (cfg) => {
  const { columns, listName } = buildSchema(cfg, 'full');
  it('has unique ASCII internal names within the SharePoint limit', () => {
    expect(listName).toMatch(/^Luanda_/);
    const names = columns.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    for (const n of names) {
      expect(n).toMatch(/^[A-Za-z][A-Za-z0-9]*$/);
      expect(n.length).toBeLessThanOrEqual(MAX_INTERNAL_NAME);
    }
  });
  it('covers every non-derived question', () => {
    const sources = new Set(columns.filter((c) => !c.meta).map((c) => c.source));
    for (const q of cfg.questions.filter((x) => x.type !== 'DERIVED')) expect(sources.has(q.id), q.id).toBe(true);
  });
  it('indexes SurveyId but does not enforce uniqueness (incompatible with own-items-only)', () => {
    expect(columns.find((c) => c.name === 'SurveyId')).toMatchObject({ indexed: true });
    expect(columns.find((c) => c.name === 'SurveyId').unique).toBeFalsy();
  });
});

describe('core profile (default, small enough to create by hand)', () => {
  it('is meta + GPS + photo reference only, and the mapper writes nothing else', () => {
    const { columns } = buildSchema(retail, 'core');
    expect(columns.length).toBeLessThan(25);
    const env = run(retail, { ...RETAIL_HAPPY, branding_photo: PHOTO_VALUE });
    const fields = toSharePointFields(retail, record(retail), env, 'core');
    const known = new Set(['Title', ...columns.map((c) => c.name)]);
    for (const k of Object.keys(fields)) expect(known.has(k), k).toBe(true);
    expect(JSON.parse(fields.ResponsesJson).answers.length).toBeGreaterThan(10);
    expect(buildSchema(customer, 'core').columns.every((c) => c.meta)).toBe(true);
  });
});

describe('mapper (full profile)', () => {
  it('maps every key into the schema with compatible values (retail)', () => {
    const env = run(retail, { ...RETAIL_HAPPY, branding_photo: PHOTO_VALUE });
    const fields = toSharePointFields(retail, record(retail), env, 'full');
    const known = new Set(['Title', ...buildSchema(retail, 'full').columns.map((c) => c.name)]);
    for (const k of Object.keys(fields)) expect(known.has(k), k).toBe(true);
    const col = (n) => buildSchema(retail, 'full').columns.find((c) => c.name === n);
    for (const [k, v] of Object.entries(fields)) {
      const c = col(k);
      if (!c) continue;
      if (c.kind === 'number') expect(typeof v, k).toBe('number');
      if (c.kind === 'multichoice') expect(Array.isArray(v), k).toBe(true);
      if (c.kind === 'choice') expect(c.choices).toContain(v);
      if (c.json) expect(() => JSON.parse(v)).not.toThrow();
    }
    expect(fields.SurveyId).toBe('sid');
    expect(fields.DurationSeconds).toBe(600);
  });

  it('writes typed GPS and photo reference columns and per-operator JSON', () => {
    const fields = toSharePointFields(retail, record(retail), run(retail, { ...RETAIL_HAPPY, branding_photo: PHOTO_VALUE }), 'full');
    expect(fields.Q12GpsLat).toBe(-8.84);
    expect(fields.Q12GpsAccM).toBe(12);
    expect(fields.Q12GpsState).toBe('captured');
    expect(fields.Q14BrandingPhotoSha).toBe(PHOTO_VALUE.sha256);
    expect(JSON.parse(fields.Q03DailySales).AFRICELL).toBeTruthy();
  });

  it('keeps the lossless envelope and customer answers', () => {
    const env = run(customer, CUSTOMER_HAPPY);
    const fields = toSharePointFields(customer, record(customer), env, 'full');
    expect(JSON.parse(fields.ResponsesJson).survey_type).toBe('luanda_customer');
    expect(Object.keys(fields).filter((k) => k.startsWith('Q')).length).toBeGreaterThan(10);
  });
});

describe('provisioning guard', () => {
  const sp = { web: { lists: { add: vi.fn(), getByTitle: vi.fn() } } };
  it('refuses without confirmNonProd or without the build flag, and touches nothing', async () => {
    await expect(createLuandaLists({ sp })).rejects.toBeInstanceOf(ProvisioningRefused);
    await expect(createLuandaLists({ sp, confirmNonProd: true })).rejects.toThrow(/PROVISIONING/);
    expect(sp.web.lists.add).not.toHaveBeenCalled();
  });
  it('is not imported by application code', () => {
    const hits = execSync('grep -rl "sync/provisioning" src --include=*.js --include=*.jsx || true').toString();
    expect(hits.split('\n').filter((f) => f && !f.endsWith('.test.js'))).toEqual([]);
  });
});

describe('Supabase migration file (checked textually, never executed)', () => {
  const sql = readFileSync('supabase/migrations/202612150001_luanda_surveys.sql', 'utf8');
  const tables = [...sql.matchAll(/create table if not exists public\.(\w+)/g)].map((m) => m[1]);
  it('enables RLS on every table', () => {
    expect(tables.length).toBe(5);
    for (const t of tables) expect(sql).toContain(`alter table public.${t} enable row level security`);
  });
  it('grants nothing to anon and defines no update/delete', () => {
    expect(sql).not.toMatch(/to\s+anon/i);
    expect(sql).not.toMatch(/grant[^;]*\banon\b/i);
    expect(sql).not.toMatch(/for\s+(update|delete)/i);
    expect(sql).not.toMatch(/grant[^;]*\b(update|delete)\b/i);
    expect(sql).toMatch(/NOT APPLIED/);
  });
  it('uses a private bucket and own-row policies', () => {
    expect(sql).toMatch(/'luanda-retail-photos', 'luanda-retail-photos', false/);
    expect(sql).toContain('owner_id = auth.uid()');
  });
});
