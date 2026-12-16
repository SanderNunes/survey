import { describe, expect, it, vi } from 'vitest';
import { createSharePointPhotoDestination, createSharePointSurveyDestination } from './sharepointDestination.js';
import { createSupabaseDestination } from './supabaseDestination.js';

const record = { survey_id: 'sid', survey_type: 'luanda_customer', payload_hash: 'h1', started_at: '2026-12-15T09:00:00Z', completed_at: '2026-12-15T09:10:00Z', owner_id: 'o', survey_version: 1, schema_version: 1, destinations: { attachments: {} }, attachments: [] };
const payload = { envelope: { answers: [] } };

function fakeSp(rows) {
  const items = { add: vi.fn(async (f) => { rows.push({ Id: 11, SurveyId: f.SurveyId, PayloadHash: f.PayloadHash }); }) };
  const query = () => ({ select: () => ({ filter: (q) => ({ top: () => async () => rows.filter((r) => q.includes(`'${r.SurveyId}'`)) }) }) });
  return { sp: { web: { lists: { getByTitle: () => ({ items: Object.assign(query(), items) }) } } }, items };
}

describe('SharePoint survey destination', () => {
  it('creates the item once and verifies by read-back', async () => {
    const { sp, items } = fakeSp([]);
    const dest = createSharePointSurveyDestination({ getSp: () => sp });
    expect(await dest.send({ record, payload })).toMatchObject({ verified: true, item_id: 11 });
    expect(items.add).toHaveBeenCalledTimes(1);
    expect(items.add.mock.calls[0][0]).toMatchObject({ SurveyId: 'sid', PayloadHash: 'h1' });
  });

  it('T19: finds an existing item with the same hash and does not add', async () => {
    const { sp, items } = fakeSp([{ Id: 4, SurveyId: 'sid', PayloadHash: 'h1' }]);
    const out = await createSharePointSurveyDestination({ getSp: () => sp }).send({ record, payload });
    expect(out).toMatchObject({ verified: true, existing: true, item_id: 4 });
    expect(items.add).not.toHaveBeenCalled();
  });

  it('T33: same SurveyId with another hash is a conflict, never overwritten', async () => {
    const { sp, items } = fakeSp([{ Id: 4, SurveyId: 'sid', PayloadHash: 'other' }]);
    await expect(createSharePointSurveyDestination({ getSp: () => sp }).send({ record, payload }))
      .rejects.toMatchObject({ kind: 'conflict' });
    expect(items.add).not.toHaveBeenCalled();
  });

  it('retryable when SharePoint is not ready', async () => {
    await expect(createSharePointSurveyDestination({ getSp: () => null }).send({ record, payload })).rejects.toMatchObject({ kind: 'retryable' });
  });
});

describe('SharePoint photo destination (attachments on the survey item)', () => {
  const bytes = new TextEncoder().encode('jpeg');
  const SHA = '3a1b5d6e8c2a4f7d9e0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f';
  const rec = (sha) => ({
    ...record, survey_type: 'luanda_retail',
    attachments: [{ attachment_id: 'p1', size_bytes: 4, sha256: sha }],
    destinations: { sharepoint: { receipt: { item_id: 7 } }, attachments: {} },
  });
  const att = { getPhoto: async () => ({ blob: new Blob([bytes]) }) };
  const mk = ({ existing = [], download = bytes.buffer } = {}) => {
    const files = existing.map((n) => ({ FileName: n }));
    const attachmentFiles = Object.assign(async () => files.slice(), {
      add: vi.fn(async (name) => { files.push({ FileName: name }); }),
      getByName: vi.fn(() => ({ getBuffer: async () => download })),
    });
    const getById = vi.fn(() => ({ attachmentFiles }));
    return { sp: { web: { lists: { getByTitle: () => ({ items: { getById } }) } } }, attachmentFiles, getById };
  };
  const shaOf = async (buf) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((b) => b.toString(16).padStart(2, '0')).join('');

  it('uploads to the item and verifies length and SHA-256 by download', async () => {
    const { sp, attachmentFiles, getById } = mk();
    const out = await createSharePointPhotoDestination({ getSp: () => sp }).send({ owner: {}, record: rec(await shaOf(bytes)), attachments: att });
    expect(out).toMatchObject({ verified: true, uploaded: ['p1'] });
    expect(getById).toHaveBeenCalledWith(7);
    expect(attachmentFiles.add.mock.calls[0][0]).toBe('sid_p1.jpg');
  });

  it('is idempotent: an existing attachment is verified, not uploaded again', async () => {
    const { sp, attachmentFiles } = mk({ existing: ['sid_p1.jpg'] });
    await createSharePointPhotoDestination({ getSp: () => sp }).send({ owner: {}, record: rec(await shaOf(bytes)), attachments: att });
    expect(attachmentFiles.add).not.toHaveBeenCalled();
  });

  it('a hash or length mismatch is retryable, never "verified"', async () => {
    const { sp } = mk({ download: new TextEncoder().encode('jpex').buffer });
    await expect(createSharePointPhotoDestination({ getSp: () => sp }).send({ owner: {}, record: rec(await shaOf(bytes)), attachments: att }))
      .rejects.toMatchObject({ kind: 'retryable' });
    const { sp: sp2 } = mk();
    await expect(createSharePointPhotoDestination({ getSp: () => sp2 }).send({ owner: {}, record: rec(SHA), attachments: att }))
      .rejects.toMatchObject({ kind: 'retryable' });
  });

  it('without a survey item there is nothing to attach to (permanent)', async () => {
    const { sp } = mk();
    const r = { ...rec('x'), destinations: { sharepoint: {}, attachments: {} } };
    await expect(createSharePointPhotoDestination({ getSp: () => sp }).send({ owner: {}, record: r, attachments: att }))
      .rejects.toMatchObject({ kind: 'permanent' });
  });

  it('a missing local photo is permanent', async () => {
    const { sp } = mk();
    await expect(createSharePointPhotoDestination({ getSp: () => sp }).send({ owner: {}, record: rec('x'), attachments: { getPhoto: async () => undefined } }))
      .rejects.toMatchObject({ kind: 'permanent' });
  });
});

describe('Supabase destination', () => {
  it('is disabled by default and never builds a client', async () => {
    const getAuthenticatedClient = vi.fn();
    const dest = createSupabaseDestination({ enabled: false, getAuthenticatedClient });
    await expect(dest.send({ record, payload })).rejects.toMatchObject({ kind: 'permanent' });
    expect(getAuthenticatedClient).not.toHaveBeenCalled();
  });

  it('refuses without an authenticated client', async () => {
    await expect(createSupabaseDestination({ enabled: true, getAuthenticatedClient: async () => null }).send({ record, payload }))
      .rejects.toMatchObject({ kind: 'permanent' });
  });

  const client = (insertError, stored) => ({
    from: () => ({
      insert: async () => ({ error: insertError }),
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: stored, error: null }) }) }),
    }),
  });

  it('inserts then verifies; duplicate with same hash is done, with other hash is a conflict (T17/T33)', async () => {
    const ok = createSupabaseDestination({ enabled: true, getAuthenticatedClient: async () => client(null, { survey_id: 'sid', payload_hash: 'h1' }) });
    expect(await ok.send({ record, payload })).toMatchObject({ verified: true });
    const dup = createSupabaseDestination({ enabled: true, getAuthenticatedClient: async () => client({ code: '23505', message: 'dup' }, { survey_id: 'sid', payload_hash: 'h1' }) });
    expect(await dup.send({ record, payload })).toMatchObject({ verified: true, existing: true });
    const conflict = createSupabaseDestination({ enabled: true, getAuthenticatedClient: async () => client({ code: '23505', message: 'dup' }, { survey_id: 'sid', payload_hash: 'zzz' }) });
    await expect(conflict.send({ record, payload })).rejects.toMatchObject({ kind: 'conflict' });
  });
});
