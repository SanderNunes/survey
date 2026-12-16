> **Authoritative current state: [`spec.md`](spec.md).** Older sections of this file may be superseded (see "Superseded decisions" there).

# Luanda Market Survey — Phase 0 specification (DRAFT for approval)

Two Portuguese questionnaires (Customer, Retail Outlet) added **alongside** the unchanged Cabinda/Namibe pre-launch form, built on a reusable browser-side survey engine.

**Constraint:** frontend-only. No custom backend: no Edge Functions, ingestion API, replication worker, outbox table, pg_cron job, extra API scope or backend framework.

| Document | Content |
|---|---|
| `traceability.md` | All 42 questions: ids, codes, PT labels, rules, validation |
| `adr.md` | ADR-1…6, data model, storage mappings, sync contract, modes, rollback |
| `security.md` | Data classification, threat model, roles, control matrix, residual risks |
| `tests.md` | Test matrix T01–T45 with acceptance criteria |

Status: **nothing is implemented.** No application code, production list, migration or deployment exists for Luanda.
The Africell Secure Implementation Standard v3.0 workbook has not been supplied; no compliance is claimed.

## Decisions required
| ID | Decision | Recommendation | Owner | Needed before |
|---|---|---|---|---|
| D1 | Authoritative store | **DECIDED: SharePoint authoritative (option 2); Supabase mirror stays off.** The SQL file stays unapplied as an unused alternative | InfoSec / Eng | Decided |
| D2 | Customer Q9 data-use gap | Add "Utiliza dados móveis? Sim/Não" for single-operator respondents | Marketing | Phase 2 |
| D3 | Q20 eligibility (e.g. Multicaixa Express alone) without new options | Marketing to define | Marketing | Phase 2 |
| D4 | Retail Q4 price granularity | One price per operator unless several SIM types | Marketing | Phase 3 |
| D5 | Retail Q5 denominations per operator | Approved, versioned list; never invented | Marketing | Gate 3 |
| D6 | Retail Q9 | Keep single combined question | Marketing | Phase 3 |
| D7 | GPS exceptions and thresholds | Exceptions need approved reason; per-campaign thresholds (pilot ≤25 m accept, >25–50 m warn, >50 m recapture/exception) | Marketing / InfoSec | Phase 3 |
| D8 | Zero vs not sold vs unknown | Keep the three states distinct | Marketing | Phase 3 |
| D9 | 16–17 eligibility, consent, privacy notice, retention | **PARTLY DECIDED:** 16–17-year-olds may be interviewed (no extra gate in the app); the 30-day encrypted duplicate signature stays. **Still open:** consent/privacy notice text (`CONSENT_TEXT` stays empty, not invented) and retention of items/photos kept in SharePoint | Legal / InfoSec | Partly decided |
| D10 | Campaign id, quotas, retail municipality list, duplicate-warning threshold (proposal 50 m) | Marketing | Marketing | Phase 3 |
| D11 | Audio | Disabled | Eng | — |
| D12 | Roles | **DECIDED: two roles only, Interviewer and Admin.** No supervisor group. Admins = SharePoint site owners; they review quality, export and change campaign mode | System owner / InfoSec | Decided |
| D13 | Approve stable codes and Portuguese labels | Review `traceability.md` | Marketing / Eng | Gate 1 |
| D14 | Consistency checks (Q7⊆Q6, retail Q6 vs products) | Soft warnings only | Marketing | Phase 2 |
| D15 | Max offline authorization period | 72 h since last successful online authentication | InfoSec | Gate 0 |
| D16 | Residual local-data risk (see `security.md`) | Accept with device controls, or reject | InfoSec | Gate 0 |

## Phases and exit gates
| Phase | Scope | Exit gate |
|---|---|---|
| 0 | These documents | Matrix + ADRs approved; D1, D9, D12, D15, D16 decided; workbook mapped; unresolved security items listed |
| 1 | Pure JS survey engine (`src/surveys/engine`) | Engine unit tests green (T01–T08, T12, T26, T37, T43, determinism, circularity); legacy regression baseline recorded before touching shared services |
| 2 | Customer survey UI, home picker, owner-bound drafts | Every customer path verified against the matrix |
| 3 | Retail survey UI, GPS, photo, grid | GPS/camera verified on real field phones; D5 loaded |
| 4 | Persistence + browser sync (Supabase tables, SharePoint lists, Dexie stores) | T15–T21, T27–T36, T39–T41, T44 pass; direct-API authorization and constraints verified on **non-production** Supabase and SharePoint |
| 5 | Verification, UAT, pilot | InfoSec approval with evidence; Marketing UAT; release authorization |

No production SharePoint lists, migrations or enablement before Gate 5.
