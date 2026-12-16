import 'fake-indexeddb/auto';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import { retailSurveyConfig as retail } from '@/config/luandaRetailSurvey';
import SurveyWizard from '@/components/SurveyWizard/SurveyWizard';
import { buildResultEnvelope } from '../engine/resultEnvelope.js';
import { resolveQuestions } from '../engine/resolveQuestions.js';
import { createAttachmentStore } from '../storage/luandaAttachmentStore.js';
import { DUP_SIGNATURE_RETENTION_DAYS, createQueueStore } from '../storage/luandaQueueStore.js';
import { PHOTO_VALUE, RETAIL_HAPPY } from '../testHelpers.js';
import { findPossibleDuplicates } from './duplicates.js';

const A = { ownerId: 'oid-a', tenantId: 't1' };
const B = { ownerId: 'oid-b', tenantId: 't1' };
let n = 0;
const photoRow = { attachment_id: 'p1', blob: new Blob(['jpeg']), mime_type: 'image/jpeg', size_bytes: PHOTO_VALUE.size_bytes, sha256: PHOTO_VALUE.sha256 };

async function queued(completedAt = '2026-12-15T09:10:00Z') {
  const att = createAttachmentStore(`sig-db-${n++}`);
  const queue = createQueueStore(att.db);
  await att.putPhoto(A, 'sid-1', photoRow);
  const r = resolveQuestions(retail, { answers: { ...RETAIL_HAPPY, branding_photo: { ...PHOTO_VALUE, attachment_id: 'p1' } } });
  await queue.enqueue(A, retail, {
    surveyId: 'sid-1', startedAt: '2026-12-15T09:00:00Z', completedAt, state: r.state,
    envelope: buildResultEnvelope(retail, r, { now: 'x' }), required: ['sharepoint'],
  });
  return { att, queue };
}
const markDone = (queue) => queue.update(A, 'sid-1', (r) => {
  r.destinations.sharepoint.status = 'done'; r.destinations.attachments.status = 'done'; return r;
});

describe('duplicate signatures', () => {
  it('open records yield phone and GPS; the warning appears for the same phone', async () => {
    const { queue } = await queued();
    const sigs = await queue.signatures(A);
    expect(sigs).toHaveLength(1);
    expect(sigs[0]).toMatchObject({ survey_id: 'sid-1', phone: RETAIL_HAPPY.seller_phone });
    expect(findPossibleDuplicates({ phone: RETAIL_HAPPY.seller_phone, gps: RETAIL_HAPPY.gps }, sigs)).toHaveLength(2);
  });

  it('after sync the payload is purged but an ENCRYPTED signature remains for the retention window', async () => {
    const { queue, att } = await queued();
    await markDone(queue);
    expect(await queue.purgeVerified(A, 'sid-1')).toBe(true);
    const raw = await att.db.surveys.get('sid-1');
    expect(raw.envelope).toBeNull();
    const text = JSON.stringify(raw, (k, v) => (v instanceof ArrayBuffer || ArrayBuffer.isView(v) ? '[bytes]' : v));
    expect(text).not.toContain(RETAIL_HAPPY.seller_phone);
    expect((await queue.signatures(A))[0]).toMatchObject({ phone: RETAIL_HAPPY.seller_phone });
  });

  it('the signature is dropped after the retention period and never shown to another owner', async () => {
    const { queue, att } = await queued('2026-12-15T09:10:00Z');
    await markDone(queue);
    await queue.purgeVerified(A, 'sid-1');
    expect(await queue.signatures(B)).toEqual([]);
    const late = Date.parse('2026-12-15T09:10:00Z') + (DUP_SIGNATURE_RETENTION_DAYS * 86_400_000) + 1000;
    expect(await queue.signatures(A, { at: late })).toEqual([]);
    expect((await att.db.surveys.get('sid-1')).dup_sig).toBeNull();
  });
});

describe('review screen with a duplicate warning', () => {
  it('shows the amber warning and still offers to finish (never blocks)', () => {
    const resolved = resolveQuestions(retail, { answers: { ...RETAIL_HAPPY, branding_photo: PHOTO_VALUE } });
    expect(resolved.complete).toBe(true);
    const engine = { resolved, mode: 'review', total: 1, current: null, currentIndex: 0, surveyId: 's', goBack() {}, jumpTo() {} };
    const warn = findPossibleDuplicates({ phone: RETAIL_HAPPY.seller_phone, gps: RETAIL_HAPPY.gps }, [{ survey_id: 'x', phone: RETAIL_HAPPY.seller_phone, gps: RETAIL_HAPPY.gps }]);
    const html = renderToStaticMarkup(<SurveyWizard config={retail} engine={engine} onFinish={() => {}} externalWarnings={warn} />);
    expect(html).toContain('Já registou uma entrevista com este telefone');
    expect(html).toContain('Concluir');
    expect(html).not.toMatch(/disabled=""[^>]*>[^<]*Concluir/);
  });
});
