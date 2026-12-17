# Legacy regression baseline (Gate 1)

Recorded 2026-12-15 on branch `main`, before any Luanda code was added.

| Check | Before Phase 1 | After Phase 1 |
|---|---|---|
| `pnpm test` | 5 files, 28 tests passed | 11 files, 74 tests passed (28 legacy unchanged + 46 new) |
| `pnpm lint` | 1106 problems (1102 errors, 4 warnings), all pre-existing (e.g. `tailwind.config.js`) | 1106 problems: unchanged. New files lint clean (`eslint src/surveys src/config/luanda*`) |
| Modified tracked files | — | none (`git diff --stat` empty) |

Phase 1 adds only new files: `src/surveys/**`, `src/config/luanda{Customer,Retail}Survey.js`, `docs/luanda/**`.
No shared service, Dexie store, route, page or i18n file was touched.

## After Phase 2 (Customer survey UI)

| Check | Result |
|---|---|
| `pnpm test` | 15 files, 98 tests passed (28 legacy unchanged) |
| `pnpm lint` | 1106 problems: unchanged; all new files lint clean |
| `pnpm build` | succeeds with the flag unset and with `VITE_LUANDA_SURVEYS_ENABLED=true` |
| Modified tracked files | `src/pages/home/index.jsx`, `src/routes/index.jsx` (flag-guarded), `src/i18n/{pt,en,fr}.json` (pure additions: new `luanda` block) |

With `VITE_LUANDA_SURVEYS_ENABLED` unset, `/home/survey` renders the existing form exactly as before and the
`/home/survey/customer` route does not exist. Drafts and completed interviews are kept in owner-scoped
localStorage (status `completed_not_synced`) until Phase 4. Interim risk: stored in plaintext (D16);
the customer survey collects no names or phone numbers.

## After Phase 3 (Retail survey UI)

| Check | Result |
|---|---|
| `pnpm test` | 19 files, 135 tests passed (28 legacy unchanged) |
| `pnpm lint` | 1106 problems: unchanged; all new files lint clean |
| `pnpm build` | succeeds with the flag unset and set. The 5 `css-syntax-error` warnings (`[&_data-slot=icon]` classes) exist before our changes (same 5 with all changes stashed) |
| Modified tracked files | `src/pages/home/index.jsx` (retail card in the flag-guarded picker), `src/routes/index.jsx` (flag-guarded `survey/retail`), `src/i18n/{pt,en,fr}.json` (additions only) |
| Legacy storage | `offlineDB.js` / `AfricellSurveyDB` untouched; photos use the separate `LuandaAttachmentsDB` |

Gate 3 status: **conditional**. Unit and render tests pass, but GPS/camera still need verification on real
fieldwork phones, and Marketing's scratch-card denominations (D5) are not loaded, so retail Q5 uses provisional denominations (100–2.000 Kz) plus "Sem stock".

## After Phase 4A (persistence + sync core)

| Check | Result |
|---|---|
| `pnpm test` | 26 files, all passing (218 before the flag test, then 220); legacy 28 unchanged |
| `pnpm lint` | 1106 problems: unchanged; new files lint clean |
| `pnpm build` | passes with no flags, surveys on, surveys + sync on (same 5 pre-existing CSS warnings) |
| Existing files modified in Phase 4A | `src/pages/home/index.jsx` (queue panel in the picker), `src/hooks/useSurveyEngine.js` (Luanda hook: async complete into the queue), `src/pages/surveys/luanda/LuandaSurveyPage.jsx`, `src/surveys/flags.js`, i18n files (additions only). `offlineDB.js`, `useSharePoint.jsx`, `syncEngine.js`, Cabinda form untouched |
| Gate 4 | **Open**: real non-production verification and D1/D9/D12/D16 decisions pending (see `phase4-status.md`) |

## After Phase 4B (photo attachments + encrypted drafts)

| Check | Result |
|---|---|
| `pnpm test` | 27 files, 235 tests passed |
| `pnpm lint` | 1106 problems: unchanged; new/touched files clean |
| `pnpm build` | passes with no flags, surveys on, surveys + sync on |
| Existing files touched | none beyond Phase 4A (Luanda hook/page only); `useSharePoint.jsx`, `offlineDB.js`, Cabinda form untouched |
| Gate 4 | open (see `phase4-status.md`) |

## After Phase 5 prep (quality indicators, duplicate warning, evidence docs)

| Check | Result |
|---|---|
| `pnpm test` | 31 files, 263 tests passed |
| `pnpm lint` | 1106 problems: unchanged; new files clean |
| New files only, plus small Luanda-only edits | `luandaQueueStore.js` (signatures), `LuandaSurveyPage.jsx`, `SurveyWizard.jsx` (external warnings), `routes/index.jsx` and `home/index.jsx` (flag-guarded link/route), i18n additions |
