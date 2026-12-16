# Control evidence pack (for InfoSec review)

**No compliance with the Africell Secure Implementation Standard v3.0 is claimed.** The workbook was not available; this table maps the controls in `security.md` to what exists, the test that proves it, and what is still unverified. Frontend-only (ADR-1): client-side validation is a usability aid, never a trust boundary.

Status key: **Verified (unit)** = proven by an automated test in this repository, not by a real environment. **Not verified** = needs the non-production SharePoint (Gate 4). **Residual** = a risk that cannot be removed by the frontend, to be accepted or compensated (D16).

| # | Control | What exists | Proving test / evidence | Status |
|---|---|---|---|---|
| 1 | Authentication | Entra/MSAL sign-in; owner = signed-in account, never a typed name (`useSurveyOwner.js`); sync uses silent delegated tokens only | `flags.test.js` (no popup in the runner); manual sign-in | Verified (unit), identity provider itself out of scope |
| 2 | Authorization, cross-interviewer isolation | SharePoint lists with "own items only" (guide, section 3); app queries are owner-scoped | `luandaQueueStore.test.js`, `luandaDraftStore.test.js`, `luandaAttachmentStore.test.js` (app-level isolation); **T23, T24, T25, T39, T42, T48 on SharePoint** | App level verified (unit); **SharePoint enforcement Not verified** |
| 3 | Input validation | Engine validation (types, ranges, phone pattern, GPS, photo shape); SharePoint column types (no unique constraint: incompatible with own-items-only) | `resolve.*.test.js`, `quality.test.js`; tampered payload T38 | UX only; server-side constraints **Not verified** |
| 4 | Idempotency | Stable `survey_id`, lookup by `SurveyId` before create, payload-hash compare, conflict never overwritten | `luandaSyncEngine.test.js` (T17, T19, T33), `destinations.test.js`; owner-scoped lookup; **no SharePoint uniqueness (residual: two devices of one owner racing)** | Verified (unit); duplicate check in admin review |
| 5 | Photos private | Photos are attachments of the own-items-only item; verified by download (size + SHA-256) | `destinations.test.js` (attachments) | Adapter verified (unit); URL access by others **Not verified** (T25, T42) |
| 6 | Secrets | No privileged keys in the bundle; Luanda code never uses the legacy anonymous Supabase client; provisioning not imported | `controls.test.js` (static scans) | Verified (static). A bundle scan of the built output is still to be run by the release owner |
| 7 | Audit | Existing local audit trail via `useAuditLog` (`SURVEY_OPENED`, `SURVEY_COMPLETED`); sync statuses and receipts per record | `luandaQueueStore.test.js` | Partly verified. No tamper-proof central audit table (Supabase audit table is written but not applied) |
| 8 | Data at rest on the device | AES-GCM, per-owner non-extractable key: queue payloads, drafts, new photos | `localCrypto.test.js`, `luandaQueueStore.test.js`, `luandaDraftStore.test.js` (ciphertext at rest, tamper detected) | Verified (unit). **Residual**: key on same device/origin, phase 3 photos plaintext, recovery export plaintext (D16) |
| 9 | Offline authorization | 72 h since the last online sign-in blocks new interviews; campaign paused/disabled blocks new interviews; drafts and sync continue | `session.test.js` (T28, T32, T40) | Verified (unit). A user can edit local storage: policy control, **Residual** |
| 10 | Rule tampering by a malicious client | Not preventable without a server | Quality flags (`quality.test.js`) and SharePoint constraints | **Residual**, mitigated by admin review |
| 11 | Sync reliability | Per-destination status, backoff, leases, Web Locks, never discards, retail never "Sincronizado" with a pending photo | `luandaSyncEngine.test.js` (T15-T20, T27, T33, T36, T45) | Verified (unit). Real-network behaviour **Not verified** |
| 12 | Duplicate / suspicious activity | Soft interview-time warning; admin flags incl. duplicates, impossible travel, volume | `quality.test.js`, `signatures.test.jsx` | Verified (unit). Thresholds are pilot defaults (D10) |
| 13 | Legacy isolation and rollback | Separate database `LuandaAttachmentsDB`, additive upgrades only, Cabinda form untouched, flags default off | `controls.test.js`, upgrade tests (v1→v2→v3), `git diff` baseline | Verified (unit); T22 regression is **manual** |
| 14 | Data minimisation and retention | Payload purged after verified sync; encrypted duplicate signature dropped after 30 days; export warns | `signatures.test.jsx`, `luandaQueueStore.test.js` | Verified (unit). 30-day duplicate-signature retention confirmed by the project owner; other retention periods await **D9** |
| 15 | Provisioning safety | Lists created by hand; helper refuses without two explicit switches and is not imported | `schema.test.js` | Verified (unit) |
| 16 | Supabase (if D1 chooses it) | Disabled; SQL written, not applied; RLS on every table, no anon, no update/delete | `schema.test.js` (textual) | **Not verified**, blocked on D1 and Entra-authenticated test users |

## Open decisions that gate release
D1, D9, D12, D16 (security), D2, D3, D5, D10, D13 (questionnaire and operations).

## Reproduce the automated evidence
`pnpm test` (all suites), `pnpm exec vitest run src/surveys/controls.test.js` (static repository controls). Results are logged per phase in `baseline.md`.

## What a reviewer should ask for next
Gate 4 run on a real non-production or approved site with the checks in `sharepoint-setup.md` section 7 and `phase4-status.md`; a scan of the **built** bundle for secrets; InfoSec decision on D16; the Standard v3.0 workbook so each row above can be mapped to its control id.

## Added: admin tab
| Control | What exists | Test | Status |
|---|---|---|---|
| Admin read of all items | `luandaAdminApi.js` with the admin's delegated token | `luandaAdminApi.test.js` (fake `sp`) | Verified (unit). **Not verified** against real SharePoint |
| Campaign mode change | confirm dialog, write, re-read check, invalid/unknown mode fails closed | `luandaAdminApi.test.js` | Verified (unit). Owner-only permission on `Luanda_Campaigns` **Not verified** |

## Added: admin workspace (delivery 2)
| Control | What exists | Test | Status |
|---|---|---|---|
| Filter preferences isolated per account, no sensitive data persisted | `filterStore.js` (tenant:owner key, free text excluded) | `filterStore.test.js`, `delivery2.interaction.test.jsx` | Verified (unit/jsdom) |
| Nothing sensitive in URLs | only `ws` and `view` read/written | `workspaceRegistry.test.js`, `AdminShell.interaction.test.jsx` | Verified (unit/jsdom) |
| Quality flags not hideable by display filters | flags computed on the complete dataset | `delivery2.test.js` | Verified (unit) |
| Dialog accessibility (focus move/trap/return/Esc) | `RecordDetail.jsx` | `delivery2.interaction.test.jsx` | Verified (jsdom); rendered review pending |
| Admin access | SharePoint permissions; shell and owner check are not a security boundary | none possible without SharePoint | **Not verified** |

## Added: analytics and exports (delivery 3)
| Control | What exists | Test | Status |
|---|---|---|---|
| No new egress or backend | analytics computed in the browser from data the admin already loaded; exports built locally | none needed (no network code in `insights/`) | Verified by inspection |
| Exports carry survey data | Excel built locally, definition sheet states base and filters, free-text search never written | `insights.test.js` | Verified (unit). Who may read it is decided by SharePoint permissions, not verified |
| No overclaiming | every card states base, eligibility, small-sample warning and "not market share" | `insights.ui.test.jsx` | Verified (jsdom) |
| Figures correct on real data | hand-computed fixtures only | `insights.test.js` | **Not verified on real interviews** |
