# Luanda Market Survey: consolidated current-state specification

**This file is authoritative.** `README.md`, `adr.md`, `traceability.md`, `phase4-status.md`, `sharepoint-setup.md` and `admin-panel.md` hold detail; where an older document disagrees with this one, this one wins (see "Superseded decisions"). Written 2026-12-16.

## Current decisions
- **SharePoint is the authoritative destination** (D1). Supabase stays disabled and unused; its SQL file is not applied.
- **Two roles only: Interviewer and Admin** (D12). Admins are SharePoint site owners. The in-app owner check is a convenience; SharePoint permissions enforce access.
- **Photos are attachments of the survey item** (no photo library). **Drafts and queued interviews are encrypted** on the device (AES-GCM, per-owner non-extractable key).
- 16-17-year-olds may be interviewed (D9, partly). The 30-day encrypted duplicate signature is kept. Offline authorisation period 72 h. No GPS exceptions (D7). `SurveyId` is indexed, **not unique** (SharePoint cannot combine unique columns with own-items-only).
- Frontend only: no custom backend, Edge Functions, outbox, migrations or new endpoints.

## 1. Implemented
- Customer (28 questions) and retail (14 questions) questionnaires on a pure engine; skip logic, per-operator repeats, stale-answer reconciliation; all in Portuguese.
- Offline collection, encrypted drafts, GPS (25/50 m), photo capture (resized, EXIF dropped), resume, account isolation, 72 h offline policy, campaign mode (active/paused/disabled).
- Browser sync engine (per-destination status, backoff, leases, Web Locks, verified attachments, recovery export), picker UI with "Sincronizar agora" and status feedback.
- Quality indicators (flags only), retail duplicate warning, file-import review page.
- Admin analytics (delivery 3): **Análise** has "Por tema" (17 themes), "Cruzamentos" (11 predefined tables) and "Por pergunta"; **Equipa** adds averages per active and per calendar day; local Excel export with a definition sheet. Definitions in [`analytics-spec.md`](analytics-spec.md); **not validated on real interviews**. Admin: workspace shell (Pré-lançamento | Luanda) with URL state; Luanda workspace with six sections: **Resumo, Entrevistas, Análise (por pergunta), Qualidade, Equipa, Campanhas**; shared filters (Angola time, account-scoped, free text never stored), record dialog with focus management, photo on demand, partial-failure/empty/loading states, inferred "enviado mais tarde" label, real PT/EN/FR admin strings.

## 2. Automated verification (unit and jsdom, no real services)
365 tests across 45 files: engine, storage, crypto, sync engine with fakes, schema/mapper, quality indicators, admin logic (filters, aggregates, field team, sync lag, filter store), admin API with a fake SharePoint, shell routing and interactions (click, keyboard, back/forward, invalid parameters), dialog focus trap/return/Esc, partial failure, i18n parity, static controls (no secrets, legacy isolation). Builds pass with the Luanda flags off, surveys on, and surveys + sync on. Repo lint unchanged at 1106 pre-existing problems; touched files are clean.

## 3. Manual verification pending (not done)
- Rendered desktop/tablet/mobile review of the admin panel; before/after screenshots (`scripts/admin-screenshots.mjs` needs your sign-in state).
- Pre-launch regression pass (data table, analytics, charts, Audities, Pendentes, exports, delete) after the tab-label fix.
- Phase 2/3 walkthroughs on real phones (GPS outdoors/indoors, camera, offline, resume, account switch).
- UAT script `uat.md`; pilot per `pilot-plan.md`.

## 4. Superseded decisions (do not follow the older text)
| Older text | Now |
|---|---|
| Supabase authoritative with Entra auth (ADR-3 preferred, `README` D1) | SharePoint authoritative; Supabase off |
| Surveyor/Supervisor/Analyst/Admin roles (`security.md` earlier, plan rev. 4) | Interviewer and Admin only |
| Private photo library `Luanda_Retail_Photos` | Attachments on the survey item |
| Drafts in plaintext localStorage (Phase 2/3) | Encrypted drafts in IndexedDB (migration kept) |
| `SurveyId` unique column (setup guide v1) | Indexed, not unique; duplicates caught by app lookup and admin review |
| Admin sidebar / global overview page (admin plan rev. 1) | Horizontal workspace selector, pre-launch default, overview deferred |
| Supervisor "file import" as the only review route | Admin tab reads SharePoint live; import page kept as fallback |

## 5. Open business decisions
D2 (single-operator data question), D3 (Q20 eligibility), D5 (scratch-card denominations; Q5 offers only "Sem stock"), D7 (GPS exceptions, thresholds per campaign), D9 (consent/privacy text; retention of SharePoint items and photos), D10 (campaign id, quotas, duplicate and quality thresholds), D13 (label approval), D16 (residual local-data risk).

## 6. Security residual risks
- Encryption key lives on the same device/origin (D16); phase 3 photos created before encryption stay plaintext; the recovery export is plaintext.
- Interviewers can **edit their own** SharePoint items (not prevented by own-items-only); site owners read everything. Needs validation and formal acceptance or a mitigation.
- A malicious client can tamper with questionnaire rules; only SharePoint column types and admin review mitigate.
- Admin tab shows seller phone, GPS and photos of everyone; keep the owner list short, MFA.
- The legacy "Audities" tab uses a hard-coded e-mail check (outside this scope); a real role source needs a server or approved mechanism.
- **No compliance with the Africell Secure Implementation Standard v3.0 is claimed**: the workbook was not available, so controls are not mapped one by one. See `controls-evidence.md`.

## 7. SharePoint dependencies (user-owned, unverified)
Lists `Luanda_Customer_Survey`, `Luanda_Retail_Survey`, `Luanda_Campaigns` created by hand per `sharepoint-setup.md` with own-items-only permissions and attachments enabled; direct-access checks (another interviewer cannot read items or attachment URLs); campaign rows present; first sync test. Nothing about real SharePoint behaviour (paging, attachments, permissions, throttling) has been exercised.

## 8. Known behaviours to review (documented, not changed)
- Campaign mode defaults to **active** when it has never been fetched (interviews are flagged `collected_while_mode_unknown`); fail-closed is a policy decision.
- `GpsAcceptM` / `GpsWarnUntilM` in `Luanda_Campaigns` are read but **not applied** (constants 25/50 m); the Campanhas view says so.
- "Enviado mais tarde" in the admin is inferred from `Created` minus `CompletedAt` (> 15 min); SharePoint holds no offline marker, and interviews still on devices are invisible to the admin.
- Admin quality flag texts come from `indicators.js` (Portuguese only).
- Analytics are descriptive of the people interviewed, never market share; see `analytics-spec.md` for bases, eligibility and assumptions awaiting your confirmation.

## 9. Release blockers
Gate 4 (real non-production SharePoint verification), Gate 5 (InfoSec approval with evidence, Marketing UAT, release authorisation), D9 consent text and retention, D16, owner-edit risk acceptance, rendered UI review, real-phone UAT. **Production readiness is not established.**
