# Phase 4A status: persistence + browser sync core

Built environment-independent. **Nothing was provisioned, migrated, deployed or enabled.** Gate 4 is **not** passed.

## Built and covered by unit tests (fakes only, no network)
| Area | Files | Tests |
|---|---|---|
| Local DB v2 (additive; legacy `AfricellSurveyDB` untouched) | `storage/luandaDb.js` | v1 to v2 upgrade with populated photos (T21 analogue) |
| Encrypted durable queue, atomic enqueue + photo manifest, leases, purge-after-verified | `storage/luandaQueueStore.js` | atomicity/rollback, idempotency, owner isolation, T45 |
| Migration of Phase 2/3 localStorage records | `migrateLocalCompleted` | verified-before-delete, corrupt kept, repeatable |
| AES-GCM at rest (queue payloads and new photos) | `security/localCrypto.js`, attachment store | round trip, non-extractable key, per-owner, IV, tamper |
| Sync engine (per-destination status, backoff + jitter, Retry-After, leases, locks) | `sync/luandaSyncEngine.js`, `errors.js`, `status.js` | T15-T20, T27, T33, T36, T45, token/401, permanent, unverified result |
| SharePoint destination: item found by SurveyId + hash compare; photos as **attachments of the item**, verified by download (size + SHA-256) | `sync/destinations/sharepointDestination.js` | against fake `sp` (T19, T33, idempotent re-upload, mismatch, no item) |
| Supabase destination (disabled; authenticated client only) | `sync/destinations/supabaseDestination.js` | disabled, no client, 23505 same/different hash |
| Schema generated from configs, mapper, guarded provisioning | `sync/schema.js`, `luandaSurveyMapper.js`, `provisioning.js` | names/limits/coverage, types, guard, not imported by app |
| SQL migration (**written, not applied**) | `supabase/migrations/202612150001_luanda_surveys.sql` | textual: RLS on all tables, no anon, no update/delete, private bucket |
| Offline authorization (72 h), campaign mode + cache | `session/*` | T28, T32, T40, mode-unknown flag |
| Status derivation, sync panel, recovery export | `sync/status.js`, `SyncStatusPanel.jsx`, `exportPending.js` | status table, render smoke |

Flags (all off by default): `VITE_LUANDA_SURVEYS_ENABLED`, `VITE_LUANDA_SYNC_ENABLED`, `VITE_LUANDA_SUPABASE_ENABLED`, `VITE_LUANDA_ALLOW_PROVISIONING`.
With sync off, interviews are saved encrypted on the device ("Guardado no dispositivo") and no SharePoint hook, token request or network call is created by the Luanda pages.

## NOT verified (needs a real non-production environment)
- SharePoint: list and column creation, unique `SurveyId` index, item create/read-back, attachment upload/download on a real item, own-items-only rule including direct attachment URLs, direct Graph calls as another account (T23, T24, T25, T39, T42, T48).
- Supabase: RLS with Entra-authenticated users, constraints rejecting tampered payloads (T38). Blocked on D1.
- Behaviour on real phones: encryption key persistence in IndexedDB, `navigator.locks`, tab kill mid-sync, quota (T29/T44 real devices), airplane-mode reconnect.
- The `Luanda_Campaigns` list does not exist yet; until it does the campaign mode defaults to `active` with `modeUnknown` (surveys are flagged `collected_while_mode_unknown`).
- `attachmentFiles.add` / `getByName(...).getBuffer()` follow the PnP API (legacy code uses `add` and listing) but were never executed against SharePoint.

## Residual risks to accept or compensate (D16, InfoSec)
1. ~~Drafts in plaintext localStorage~~ **Closed in 4B**: drafts are encrypted in IndexedDB; old plaintext drafts are migrated after read-back. Remaining: an abrupt kill can lose the last ~1 s of edits (the pagehide write cannot be awaited).
2. The key sits on the same device/origin: it stops casual inspection and copies of the database file, not malicious code on the origin or someone using the unlocked profile.
3. Legacy data is not re-encrypted. Phase 3 photos created before this phase remain readable as plaintext.
4. The recovery export is plaintext and sensitive (warned in the UI).
5. Offline-period enforcement runs only when sync is enabled (it relies on the online sign-in time the sync runner records), and a determined user can alter local storage: it is a policy control, not a trust boundary.
6. Questionnaire-rule tampering by a malicious client cannot be prevented without a server; mitigated only by destination constraints and admin review.

## Open decisions
D1 decided (SharePoint), D12 decided (Interviewer/Admin), D9 partly decided (consent text and SharePoint retention open), D16 open (residual risk), D2, D3, D5, D7 (exceptions), D13.

## Next
Provision a non-production SharePoint site with `createLuandaLists({sp, confirmNonProd: true})` (and a human-created private photo library), set `VITE_LUANDA_SYNC_ENABLED=true` there, run the manual checks in the plan, record results here, then Phase 5.

## Update: manual SharePoint setup (same site)
Lists are created by hand on the existing site, following `sharepoint-setup.md` (generated from `sync/schema.js`). Added a `core` column profile (default): meta + GPS + photo reference, 13 customer and 19 retail columns; every answer is also stored in `ResponsesJson`. `VITE_LUANDA_SP_PROFILE=full` is only for the guarded provisioning helper. Open point for the user: photo library cannot enforce own-items-only access; alternative is item attachments (code change).

## Phase 4B (closes two 4A gaps)
- Photos are attachments of the survey item: they inherit the list's own-items-only access, the library and its permission hole are gone. The photo step runs only after the survey item exists (no orphan uploads). Accepted residual: surveyors can edit their **own** items; site owners / Manage Lists bypass own-items-only. Still to confirm manually: attachment URLs are denied to other interviewers.
- Drafts are encrypted (AES-GCM, per-owner key) in `LuandaAttachmentsDB` v3. A draft that exists but cannot be decrypted blocks starting a new interview (explicit discard only), so it can never be overwritten silently. No plaintext fallback.
- Still open: key on the same device (D16), legacy plaintext Phase 3 photos, plaintext recovery export, Gate 4 evidence, D1/D9/D12/D16.

## Phase 5 prep (see `quality-indicators.md`, `uat.md`, `pilot-plan.md`, `controls-evidence.md`)
Built: admin quality indicators (pure module + file-import page at `/home/survey/quality`, flags only), retail duplicate warning on the review screen (own device, never blocks), encrypted 30-day duplicate signature (pending D9), UAT script, pilot plan, control evidence pack, static repository-control tests. Gate 5 remains open.
