// Recovery file for a stuck device (ADR 4.7): the signed-in owner's records
// that have not been delivered, with photos as base64. Own records only.
// The file is plaintext and sensitive: the UI warns before download.

const toBase64 = (buf) => {
  let s = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

export async function buildPendingExport({ owner, queue, attachments, now = () => new Date().toISOString() }) {
  const records = [];
  for (const r of await queue.listOpen(owner)) {
    const payload = await queue.readPayload(owner, r.survey_id);
    const photos = [];
    for (const ref of r.attachments) {
      const p = await attachments.getPhoto(owner, ref.attachment_id);
      if (p) photos.push({ ...ref, base64: toBase64(await p.blob.arrayBuffer()) });
    }
    records.push({
      survey_id: r.survey_id, survey_type: r.survey_type, survey_version: r.survey_version,
      schema_version: r.schema_version, started_at: r.started_at, completed_at: r.completed_at,
      payload_hash: r.payload_hash, destinations: r.destinations, envelope: payload?.envelope ?? null, photos,
    });
  }
  return { format: 'luanda-pending-export', version: 1, exported_at: now(), owner_id: owner.ownerId, records };
}
