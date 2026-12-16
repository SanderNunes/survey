# Security design (DRAFT) — Luanda surveys

Baseline: Africell Secure Implementation Standard v3.0 — Intranet. **The workbook has not been supplied.** This is a preliminary design, not a compliance assessment. Each applicable control must be mapped and evidenced by the security team before Gate 0 and verified in Phase 5.

## Data classification (proposed, confirm with InfoSec)
| Data | Class | Notes |
|---|---|---|
| Seller phone number, neighbourhood, exact outlet GPS | Personal / confidential | Retail Q11–Q12 |
| Branding photos | Confidential | may incidentally include people; guidance forbids it |
| Customer answers (no name/phone collected) | Internal | 16–17-year-olds possible (D9) |
| Enumerator identity, durations, audit events | Internal | |
| Local pending records on devices | Same class as source | see local protection |

## Threat model (summary)
| Threat | Mitigation | Residual |
|---|---|---|
| Surveyor reads/modifies others' records | RLS (`owner_id`), SharePoint item permissions; verified by direct API tests T24 | depends on verification |
| Anonymous writes | No anon access to Luanda tables | none if policies verified |
| Public photo URLs | Private bucket/library, no public links | verify T25/T42 |
| Tampered client bypasses questionnaire rules | DB CHECK constraints, SharePoint column types, admin review flags | **accepted risk: cannot be prevented without a server** |
| Lost/stolen device with pending data | AES-GCM local encryption, device lock/MDM, retention limit, remote wipe | **D16** |
| Second user on same browser profile | Owner-bound records, no deletion, separate browser profiles per surveyor | **D16** |
| Expired/revoked identity collects forever | offline period limit (D15) blocks new surveys | data already stored remains until owner syncs |
| Duplicate or conflicting submissions | UUID PK, payload hash, conflict status | none |
| Secrets in browser | Only public/delegated tokens; no service-role key; bundle scan | verify |

## Roles (D12, decided: two roles)
| Capability | Interviewer | Admin |
|---|---|---|
| Conduct survey | yes | no |
| Resume own drafts | yes | no |
| Read submissions | own only | all (SharePoint site owner, by design) |
| Review flagged submissions (quality page) | no | yes |
| Export identifiable records / approve recovery export | own pending only | yes |
| Manage campaign config (mode) | no | yes |

Role gating in the browser is not a trust boundary. Enforcement is SharePoint permissions only (own-items-only for interviewers; admins bypass it as site owners). Admin accounts are therefore high-value and need conditional access/MFA. D1: Supabase is not used.

## Local data protection (specific mechanism)
1. Logical isolation by `owner_id` (policy/usability control only).
2. Payloads and photo blobs encrypted with WebCrypto AES-GCM using a per-owner non-extractable `CryptoKey` stored in IndexedDB.
3. **Limits:** the key lives on the same device and origin. It defends against casual inspection and copies of the database file. It does **not** defend against malicious code on the origin, a person using the unlocked device/profile, or a second user in the same profile running the app. Required compensating controls: device lock, full-disk encryption/MDM, separate browser profile per surveyor, wipe capability.
4. Local payload purged after all destinations verified; maximum retention for unsynchronized records (D9) with a warning before purge, never silent.
5. Legacy data is not retro-encrypted.

## Control matrix — what the frontend can and cannot enforce
| Control | Enforced by | Status |
|---|---|---|
| Authentication | Entra/MSAL; Supabase Auth via Entra (D1 preferred) | enforceable |
| Authorization / data isolation | RLS, SharePoint permissions | enforceable **only if verified** |
| Input validation | DB constraints and column types; client validation is UX only | partial |
| Idempotency | App lookup of `SurveyId` among own items; SharePoint cannot enforce uniqueness together with own-items-only; admin review reports repeated ids | partial (residual) |
| Private photos | bucket/library permissions | verify |
| Secrets | no privileged keys in the bundle | verify by repo and bundle scan |
| Audit | insert-only table | enforceable; cannot prove client honesty |
| Offline data | AES-GCM + device controls | residual risk (D16) |
| Rule tampering by malicious client | none without a server | residual risk |
| Sync after browser closes | impossible | documented limitation |

## Security by phase
0 threat model, classification, control mapping · 1 input validation · 2 Entra auth, owner-bound drafts, session · 3 GPS privacy, photo validation, local protection · 4 RLS, constraints, secrets, audit, SharePoint permissions · 5 verification, evidence, approval.

## Release condition
Production release is **blocked** until each residual item is resolved or formally approved with a compensating control by InfoSec, and the workbook controls are assessed.

## Phase 3 addendum — retail data on the device (interim)
The retail survey adds seller phone number, exact outlet GPS and branding photos to what is stored locally before Phase 4.
- Interview drafts/records: owner-scoped `localStorage` (plaintext, see D16).
- Photos: separate IndexedDB database `LuandaAttachmentsDB`, records bound to `owner_id`/`tenant_id`, `upload_status: pending`. The legacy `AfricellSurveyDB` is untouched. Blobs are plaintext until the AES-GCM protection of ADR section 4.6 is implemented in Phase 4.
- Photos are re-encoded through a canvas (max edge 1280 px, JPEG), which drops EXIF metadata including embedded GPS tags. The enumerator guidance forbids people and identity documents.
- Explicit discard of an unfinished interview deletes its photos; completed interviews keep them until synced. Nothing is deleted on logout.
- GPS exceptions are **not allowed** (`GPS_EXCEPTIONS_ALLOWED = false`, D7 pending). Accuracy > 50 m must be recaptured; 26–50 m is accepted with a warning (pilot defaults, to become campaign configuration).
- The retail page tells enumerators to keep the screen lock enabled. Device lock, disk encryption/MDM and separate browser profiles remain the compensating controls (D16).

## Phase 4A addendum: local protection and sync
- Completed interviews: encrypted queue (AES-GCM, per-owner non-extractable key) in `LuandaAttachmentsDB` v2. New photos are encrypted too. Limits and residual risks are listed in `phase4-status.md` (D16).
- Sync uses the signed-in owner's delegated SharePoint token only; background sync never opens a popup; a 401 stops the run without consuming attempts.
- The Supabase destination is disabled and refuses to use the legacy anonymous client; the SQL migration is written but not applied and requires D1 plus verified RLS.
- Offline authorization: 72 h since the last online token (D15), only new interviews are blocked; paused/disabled campaigns block new interviews only.
- Provisioning is guarded (`confirmNonProd` and `VITE_LUANDA_ALLOW_PROVISIONING`) and not imported by application code.

## Phase 4B addendum
- Photos: attachments on the survey item (own-items-only inheritance), verified by download (size + SHA-256). No separate library.
- In-progress drafts: encrypted at rest (AES-GCM, per-owner non-extractable key) in IndexedDB; plaintext localStorage drafts are migrated and removed after read-back. Unreadable draft: no silent overwrite.
- Residual: key on the same device/origin (D16); surveyors may edit their own SharePoint items; abrupt-kill window of about 1 s for the last draft write; plaintext Phase 3 photos created earlier; plaintext recovery export.

## Admin tab (Luanda)
The admin tab reads personal data (seller phone, GPS, photos) of **all** interviewers. SharePoint decides access (site owners only; the in-app owner check is only a convenience). Keep the owner list short and MFA-protected. Changing the campaign mode writes to `Luanda_Campaigns` (owner-only list per the setup guide) and is re-read to verify; it stops only NEW interviews on devices once they reconnect.

## Admin map (third-party tiles)
The admin "Mapa" view draws interview GPS points with Leaflet over OpenStreetMap tiles (the "light" map is the same tiles restyled with a CSS filter; CARTO Positron was rejected because its keyless endpoint now requires an API key). The browser requests tiles from `tile.openstreetmap.org` for the area being viewed; **no survey data, ids or interview coordinates are sent** (points, clusters and the density layer are drawn locally). Coordinates are never put in the URL. Photos come from SharePoint with the admin's own token, only when a record is opened. If a Content-Security-Policy is introduced, `img-src` must allow `https://*.tile.openstreetmap.org` (or swap the provider in `src/pages/admin/luanda/mapConfig.js`). OSM's tile policy allows low-volume use; heavy use needs a self-hosted or commercial provider. Needs InfoSec confirmation that this egress is acceptable.
