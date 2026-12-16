# Controlled pilot plan (draft for approval)

Purpose: confirm that collection, offline behaviour, sync and review work with real interviewers before wider fieldwork. **Production collection stays disabled until Gate 5** (InfoSec approval with evidence, Marketing UAT sign-off, release authorisation).

## Scope
- One municipality, 3-5 interviewers, about one week, target about 60 customer and 30 retail interviews (numbers to confirm with Marketing, D10).
- Phones: the actual fieldwork phones, Chrome or the installed PWA, screen lock enabled, one dedicated browser profile per interviewer where possible (D16 compensating control).
- Build: flags `VITE_LUANDA_SURVEYS_ENABLED` and `VITE_LUANDA_SYNC_ENABLED` on for pilot users only; `VITE_LUANDA_SUPABASE_ENABLED` and provisioning off.

## Preconditions (all must be true)
1. Gate 4 evidence recorded in `phase4-status.md`: SharePoint lists created per `sharepoint-setup.md`, direct-access checks T23, T24, T25, T39, T42, T48 passed with an ordinary interviewer account, attachment URLs denied to another interviewer.
2. Decisions written down: D1 decided (SharePoint authoritative), D12 decided (Interviewer and Admin only), D9 partly decided (16-17 allowed, 30-day duplicate signature kept; **still needed: consent/privacy text and SharePoint retention**), D16 (residual local risk accepted or compensated), D5 (scratch-card denominations loaded), D2, D3, D13, D10 (campaign id, quotas, thresholds).
3. UAT (`uat.md`) signed off, with no open blocking defect.
4. Phase 2 and Phase 3 manual walkthroughs done on real phones (GPS outdoors/indoors, camera).
5. A named owner for the pilot, a admin with review access, and a contact for incidents.
6. Interviewers briefed: keep the screen lock on, stay signed in online at least once every 72 hours, never photograph people or ID documents, what the amber warnings mean.

## Daily routine
- Start: open the app online once (refreshes sign-in and campaign mode). During the day: collect, offline is fine.
- End of day: connect to Wi-Fi, open the app, check the status panel until everything shows "Sincronizado". Anything else is reported the same day. "Exportar pendentes" only on instruction.
- Admin, daily: export the two lists to Excel, load them in the quality page, review flags, write down decisions (re-visit, accept, retrain). Flags never delete or reject records.

## Metrics (reviewed daily, summarised at the end)
| Metric | Target to confirm |
|---|---|
| Interviews synced within 24 h of completion | ≥ 95% |
| Lost or duplicated interviews | 0 |
| Records needing intervention or in conflict | 0 unresolved at end |
| Median interview duration vs the UAT estimate | within ±30% |
| Retail GPS: ≤ 25 m / 26-50 m | report the split, tune thresholds |
| Retail photo present | 100% |
| Flagged records and the flag mix | report; calibrate D10 thresholds |
| Interviewer feedback (usability, wording) | collected in a short form |

## Stop criteria (pause the pilot immediately)
Set the campaign row `Mode = disabled` (devices stop **new** interviews when they reconnect), and tell interviewers to keep finishing and syncing what they already hold.
- Any lost or duplicated interview.
- Any interviewer able to see another interviewer's items or photos.
- Sync failure rate over 10% for a day, or any record stuck in conflict or "Requer intervenção" that cannot be explained.
- A lost or stolen phone holding unsynced interviews (see the incident steps).
- Any security incident or suspected exposure of seller phone, GPS or photos.

## Rollback
1. Campaign `Mode = disabled`. 2. Next build with the Luanda flags unset (the Cabinda form is unaffected). 3. Interviewers sync what remains. 4. If a device is stuck, its owner uses "Exportar pendentes" and the file is handled under D12. IndexedDB changes are additive: roll forward with a fixed build, never back (ADR 4.7).

## Incident: lost or stolen phone
Report at once. Disable the user's access in Entra (tokens stop working, so nothing new syncs). Data on the phone is encrypted with a key that is on the same device (D16), so treat its contents as potentially exposed until InfoSec says otherwise. The interviewer's already-synced items stay in SharePoint; unsynced ones are lost unless an export exists.

## After the pilot
Delete test and pilot data not needed for analysis according to D9; delete any exported files; record results and calibrated thresholds in this document; InfoSec and Marketing decide on wider rollout (Gate 5).
