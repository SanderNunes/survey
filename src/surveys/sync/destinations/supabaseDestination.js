// Supabase destination. DISABLED unless the Luanda Supabase flag is on AND an
// AUTHENTICATED client is supplied. It never falls back to the legacy
// anonymous client (src/services/supabase/client.js): the new tables have no
// anon access, so that client could not write to them anyway.

import { getSurvey } from '../../registry.js';
import { SyncError } from '../errors.js';

const TABLES = { luanda_customer: 'luanda_customer_surveys', luanda_retail: 'luanda_retail_surveys' };

export function createSupabaseDestination({ enabled, getAuthenticatedClient }) {
  return {
    name: 'supabase',
    enabled: !!enabled,
    async send({ record, payload }) {
      if (!enabled) throw new SyncError('permanent', 'Supabase destination is disabled');
      const client = await getAuthenticatedClient?.();
      if (!client) throw new SyncError('permanent', 'No authenticated Supabase client (D1 not approved)');
      const table = TABLES[record.survey_type];
      const config = getSurvey(record.survey_type).config;
      const row = {
        survey_id: record.survey_id, survey_version: config.version, schema_version: config.schemaVersion,
        campaign_id: record.campaign_id, started_at: record.started_at, completed_at: record.completed_at,
        payload_hash: record.payload_hash,
        collected_while_mode_unknown: !!record.collected_while_mode_unknown,
        responses: payload.envelope,
      };
      const { error } = await client.from(table).insert(row);
      if (error && error.code !== '23505') throw Object.assign(new Error(error.message), { status: Number(error.status) || 500 });
      // Always read back OWN row: verifies the write and resolves duplicates by hash.
      const { data, error: readErr } = await client.from(table).select('survey_id,payload_hash').eq('survey_id', record.survey_id).maybeSingle();
      if (readErr || !data) throw new SyncError('retryable', 'read-back verification failed');
      if (data.payload_hash !== record.payload_hash) throw new SyncError('conflict', 'survey_id exists with a different payload');
      return { verified: true, existing: !!error };
    },
  };
}
