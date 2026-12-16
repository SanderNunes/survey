> **Superseded in part:** see [`spec.md`](spec.md) for the current decisions (SharePoint authoritative, two roles, photo attachments, encrypted drafts).

# Architecture decision records and data model (DRAFT)

## ADR-1 Frontend-only
All logic runs in the browser: survey engine, validation, sync. Client-side validation is a usability aid, **not a trust boundary**. Enforcement comes only from managed services (Entra, SharePoint permissions, Supabase RLS/constraints/storage policies).
Consequence: a malicious client can bypass questionnaire rules. Mitigation: DB constraints, review flags, supervisor review. Residual risk in `security.md`.

## ADR-2 Identity
- Existing Entra ID/MSAL sign-in; delegated Graph tokens for SharePoint.
- Supabase for Luanda must not use the anonymous key. Either (a) Supabase Auth configured with Entra as a managed Azure/OIDC provider (configuration, not custom code) so RLS keys on the signed-in user; or (b) no Supabase mirror.
- The interviewer-name modal is a display label only; authoritative identity is the signed-in account.

## ADR-3 Authoritative destination (D1)
- **Preferred** (if (a) is confirmed and RLS verified on non-prod): Supabase Postgres authoritative; SharePoint list is a second destination; private bucket for photos.
- **Fallback:** authenticated SharePoint (list + private document library with unique permissions) authoritative; new Supabase mirror stays off.
- New Luanda tables never inherit the legacy anon insert-only policy. The legacy pre-launch path is unchanged.

## ADR-4 Managed controls only
Entra (identity, conditional access), SharePoint permissions, Supabase RLS, constraints, private storage policies, protected audit table. Controls the frontend cannot enforce are listed in `security.md` and block production release until resolved or formally approved.

## ADR-5 Browser synchronization
Extend the existing Dexie queue and sync patterns. Sync runs only while the app is open and authenticated; it cannot be guaranteed after the browser closes. Background Sync API is best-effort only.

## ADR-6 Legacy isolation
Do not modify `src/pages/surveys/cabinda/index.jsx`, `src/config/preLaunchSurvey.js`, `preLaunchSurveyMapper.js`, or legacy audio/queue behavior. New Dexie stores are additive; compatibility adapters only. A legacy regression baseline is recorded before any shared-service edit.

## Survey engine contract
Pure JS in `src/surveys/engine/` (no React). Resolution after every answer change:
1. normalise direct answers (exclusive options, trim);
2. recompute upstream derived answers;
3. evaluate dependent visibility;
4. expand repeated questions (per operator);
5. reconcile stale/invalid answers; loop to steps 2–5 until stable (bounded, e.g. 10 passes; exceeding = error);
6. validate;
7. update navigation and progress.
Config is checked at load: circular dependencies are an error. Resolution is deterministic and idempotent. Output contains only applicable answers. Ids are stable (`q13:UNITEL`); answers store `{code, label}`; drafts store `survey_type`, `survey_version`, `schema_version`.

## Data model (Supabase, only if D1 = preferred; additive, non-prod first)
| Entity | Key columns |
|---|---|
| `luanda_customer_surveys` | `survey_id uuid PK`, `survey_version`, `schema_version`, `campaign_id`, `owner_id default auth.uid()`, `started_at`, `completed_at`, `received_at default now()`, `duration_seconds`, `payload_hash`, `review_status`, typed columns (municipality, sex, age_range, spend bands…), `responses jsonb`, CHECK constraints |
| `luanda_retail_surveys` | same envelope + `seller_phone`, `gps_lat/lng numeric`, `gps_accuracy_m numeric`, `gps_status`, `outlet_type`, per-operator grid/prices in `responses jsonb` |
| `survey_campaigns` | `campaign_id`, `survey_type`, `name`, `quotas jsonb`, `gps_thresholds jsonb`, `mode` (active/paused/disabled), `valid_from/to`; read-only to surveyors |
| `survey_attachments` | `attachment_id`, `survey_id`, `kind`, `mime_type`, `size_bytes`, `sha256`, `storage_path`, `upload_status` |
| `survey_audit_log` | insert-only, append-only; read by supervisor/admin |
No outbox table; queue state lives only in IndexedDB. A reporting view gives one row per survey per operator.
RLS: authenticated only; surveyor INSERT/SELECT own rows, no UPDATE/DELETE; supervisor reads team; analyst reads aggregates through a view; no anon. Private bucket; owner writes own path; role-based read; no public URLs; MIME/size limits.

## Storage mappings
| Data | Supabase | SharePoint |
|---|---|---|
| Single choice | text code | Choice (label) + code column where needed |
| Multi choice | `jsonb`/`text[]` | Multi-choice column (JSON text if the option list is dynamic) |
| Spend/price/SIM count | numeric/int | Number |
| GPS lat/lng/accuracy | numeric | Number |
| Per-operator / grid | `jsonb` | Note (JSON) |
| Timestamps | timestamptz | DateTime |
| Correlation id | `survey_id` PK | `SurveyId` unique indexed text |
| Photo | private bucket path | private library item (fallback) |
Comma-joined text is never the canonical representation.

## Sync contract
```
completed → IndexedDB txn (survey + attachment manifest) → check connectivity + auth
→ Supabase → SharePoint → attachments → all required destinations confirmed → synchronized
```
Per-record independent statuses: `supabase_status`, `sharepoint_status`, `attachment_status` ∈ {pending, done, failed, conflict}. Retry repeats only failed destinations. Overall UI status is derived; Retail is never "Sincronizado" while the photo is pending.
- Supabase plain INSERT. Unique violation (23505) ⇒ read own row, compare `payload_hash`: equal ⇒ done; different ⇒ `conflict`, never overwrite, flagged.
- SharePoint: query by `SurveyId` before create (lost-ack safe).
- Backoff with jitter; honour 429 `Retry-After`; Web Locks per record (multi-tab); lease timeout on `syncing` to recover interrupted jobs; failed records never discarded.
- Photos upload independently; verify size and sha256.

## Offline identity isolation
Every draft/queue record/attachment stores `owner_id`, `tenant_id`, `campaign_id`. Queue reads and submits only the signed-in owner's records with that owner's tokens. Other users see only a count of pending records of another user. Nothing is deleted on logout.
Offline authorization period (D15, proposal 72 h): after expiry or revoked/expired identity, no new surveys; completed records and drafts stay stored but cannot sync until the same owner re-authenticates. Recovery: owner signs in, or supervisor-authorised export.

## Campaign modes
| Capability | Active | Paused | Disabled |
|---|---|---|---|
| Start new survey | yes | no | no |
| Finish existing draft | yes | yes | yes |
| Sync queued surveys | yes | yes | yes |
| Upload pending photos | yes | yes | yes |
| Legacy pre-launch form | unaffected | unaffected | unaffected |
Mode is read when online and cached with a timestamp. **Limitation:** an offline device cannot learn of a suspension; it follows the cached mode until reconnection or until the offline authorization period expires. On reconnect the app refreshes the mode first, blocks new starts, still syncs collected surveys, and records with `collected_while_mode_unknown` are accepted but flagged for supervisor review.

## Rollback and IndexedDB recovery
Older builds may fail to open an upgraded Dexie database (`VersionError`). Strategy: additive-only schema changes; roll **forward** with a fixed build; service-worker update flow keeps clients on the newest build; campaign mode is the emergency stop; a built-in "export pending surveys" recovery file for stuck devices; a test that an old build fails safely without deleting data (T41).
