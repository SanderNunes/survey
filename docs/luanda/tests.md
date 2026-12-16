# Test matrix (DRAFT)

Unit/engine tests run with vitest (`pnpm test`). Integration tests use mocks in development; the Phase 4 gate also runs against **real non-production** Supabase and SharePoint. E2E uses Playwright. GPS/camera tests run on the actual field phones.

| ID | Scenario | Acceptance criteria | Layer |
|---|---|---|---|
| T01 | All 42 items match source | Ids, options, types, rules equal `traceability.md`; snapshot test | unit |
| T02 | Single operator, uses data | Q8/Q9 ★ auto-filled; Q10 asked once; Q11/Q12 shown | unit |
| T03 | Single operator, no data | Q9 = NO_DATA (per D2); Q12 hidden | unit |
| T04 | Voice ≠ data operator | Q10 asked for both operators | unit |
| T05 | Voice = data operator | Q10 asked once | unit |
| T06 | Earlier answer changed | Dependent answers removed; new required questions requested; output has only applicable answers | unit |
| T07 | Exclusive options | Selecting Nenhuma/NONE clears others and vice versa (Cust Q18, Q20; Ret Q1, Q2, Q5, Q6, Q10, Q14) | unit |
| T08 | Afrimoney combinations | Q19 shown whenever Afrimoney absent; Q20 eligibility per D3 | unit |
| T09 | Retail sells only airtime | No SIM count/price rows | unit |
| T10 | Retail sells only SIMs | No EVC/SC columns, Q5 hidden | unit |
| T11 | Retail sells neither | Q3–Q6 hidden, flow completes | unit |
| T12 | Retail multi-operator grid | Rows = union(Q1,Q2) minus NONE; all cells validated | unit |
| T13 | GPS permission denied/timeout/unsupported | Clear message, retry, exception path only per D7 | device |
| T14 | Missing/invalid photo | Cannot submit; wrong type/size rejected; unbranded still needs photo | device |
| T15 | Complete interview offline | Stored in IndexedDB; status "Guardado no dispositivo" | integration |
| T16 | Browser closed before sync | Reopen: queue intact, sync resumes | integration |
| T17 | Duplicate retry | Single row per `survey_id` | integration |
| T18 | Supabase ok, SharePoint fails | Only SharePoint retried; no second insert | integration |
| T19 | SharePoint ok, ack lost | Retry finds item by `SurveyId`, no duplicate | integration |
| T20 | Photo upload fails | Survey saved, status "Anexos pendentes", independent retry | integration |
| T21 | Dexie migration with legacy records | Legacy queue/audio intact and syncing | integration |
| T22 | Legacy pre-launch regression | Cabinda/Namibe save, sync, draft resume unchanged | e2e |
| T23 | Unauthorized survey access | Direct API calls denied | real non-prod |
| T24 | Cross-surveyor isolation | Surveyor B cannot read/write A's rows by direct API | real non-prod |
| T25 | Photo without authorization | Denied; no public URL | real non-prod |
| T26 | Draft after version change | Not silently resumed | unit |
| T27 | Multiple tabs | One worker per record (Web Locks) | integration |
| T28 | Expired auth offline | Collect until offline limit; cannot sync; data preserved | integration |
| T29 | Storage quota exhausted | Clear message; no data loss | integration |
| T30 | Reconciliation of partial destinations | Per-destination statuses correct after mixed failures | integration |
| T31 | Surveyor A logs out, B logs in | B sees count only; cannot open or submit A's records; nothing deleted | integration |
| T32 | Revoked/expired identity after offline period | No new surveys; sync blocked until owner re-auth; data preserved | integration |
| T33 | Same UUID, different payload | `conflict` status; no overwrite | integration |
| T34 | Reserved | (server replication test removed under frontend-only constraint) | — |
| T35 | Reserved | (server ack-loss replaced by T19) | — |
| T36 | Photo uploaded, survey submit fails | Orphan handled; retry safe; status accurate | integration |
| T37 | Main operator changes after spend entered | Spend invalidated and re-requested | unit |
| T38 | Tampered client payload | Rejected by DB constraints or flagged for review | real non-prod |
| T39 | Write to another table/list | Denied by policy | real non-prod |
| T40 | Campaign paused/disabled with pending data | No new starts; pending surveys and photos still sync | integration |
| T41 | Older build with upgraded IndexedDB | Fails safely, no data deleted, recovery export works | integration |
| T42 | Unauthorized photo retrieval | Denied | real non-prod |
| T43 | Q5 "Sem stock" vs denominations | Mutually exclusive per operator | unit |
| T44 | Insufficient storage for required photo | Submission blocked with message | integration |
| T45 | Interrupted sync job recovery | Lease expires, record re-queued, no duplicate | integration |
| T46 | Determinism / circularity | Re-resolution of unchanged answers identical; cyclic config fails at load | unit |
| T47 | Q7 ⊆ Q6 | Soft warning only; never blocks | unit |
| T48 | Direct Graph/API authorization | Surveyors cannot read others' SharePoint items | real non-prod |

Final release gate: full suite plus real non-production integration suite green, with evidence archived.
