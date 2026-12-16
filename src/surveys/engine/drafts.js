// Draft envelope. A draft is only resumable against the exact questionnaire
// version it was started with; otherwise the caller must offer discard.

export function makeDraft(config, state, { now = new Date().toISOString() } = {}) {
  return {
    survey_type: config.type,
    survey_version: config.version,
    schema_version: config.schemaVersion,
    saved_at: now,
    state,
  };
}

/** @returns {{ok: boolean, reason?: string}} */
export function isDraftCompatible(draft, config) {
  if (!draft || typeof draft !== 'object') return { ok: false, reason: 'invalid_draft' };
  if (draft.survey_type !== config.type) return { ok: false, reason: 'survey_type_mismatch' };
  if (draft.survey_version !== config.version) return { ok: false, reason: 'survey_version_mismatch' };
  if (draft.schema_version !== config.schemaVersion) return { ok: false, reason: 'schema_version_mismatch' };
  return { ok: true };
}
