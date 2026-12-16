// Single Dexie database for Luanda local data. It is OUR database: the legacy
// AfricellSurveyDB (src/db/offlineDB.js) is never opened or altered here.
// Schema changes are additive only (roll forward, never back; see ADR 4.7).
import Dexie from 'dexie';

export const LUANDA_DB = 'LuandaAttachmentsDB';

export function createLuandaDb(name = LUANDA_DB) {
  const db = new Dexie(name);
  // v1 (Phase 3): photos only.
  db.version(1).stores({ attachments: 'attachment_id, survey_id, owner_id' });
  // v2 (Phase 4): queued interviews + per-owner key material. Additive.
  db.version(2).stores({
    attachments: 'attachment_id, survey_id, owner_id',
    surveys: 'survey_id, owner_id, status, survey_type, next_retry_at',
    keys: 'key_id',
  });
  // v3 (Phase 4B): encrypted in-progress drafts. Additive.
  db.version(3).stores({
    attachments: 'attachment_id, survey_id, owner_id',
    surveys: 'survey_id, owner_id, status, survey_type, next_retry_at',
    keys: 'key_id',
    drafts: 'draft_key, owner_id',
  });
  return db;
}
