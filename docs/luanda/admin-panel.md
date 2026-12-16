# Admin panel: survey workspaces

Status of the incremental refinement of `/home/admin`. The existing Africell/PCX look is the visual source of truth; this is not a redesign. Frontend only: no backend, permissions, migrations, production writes or endpoints.

## Architecture (delivery 1: workspace foundation)
- `src/features/admin/AdminShell.jsx` (route `admin`, still inside `AdminRoute`): a thin horizontal **workspace selector** (icon + text, scrolls on phones) above the active workspace. No sidebar, no second page header.
- `src/features/admin/workspaceRegistry.js`: one entry per survey workspace (`prelaunch` default, `luanda` only when `VITE_LUANDA_SURVEYS_ENABLED=true`). **To add a survey:** add an entry (id, label key, views) and a component in `AdminShell`.
- URL state: `?ws=luanda&view=records`. Unknown/disabled workspaces fall back to pre-launch, unknown views to the workspace default (URL rewritten with `replace`). Only `ws` and `view` appear in the URL: never filters, ids, phone numbers, GPS or answers.
- With the Luanda flag off there is one workspace, so the shell renders the legacy admin page alone.
- Legacy page (`src/pages/admin/index.jsx`): the temporary Luanda tab was removed, and the tab labels were fixed (`hidden xs:inline` used an undefined breakpoint, so labels never showed). The tab bar also scrolls horizontally on phones. Analytics, charts, table and data logic are untouched (`git diff` shows only these lines).
- The shell neutralises the legacy page's `min-h-screen` with a scoped class so the selector does not add a spurious scroll; check for duplicate headers, nested containers, padding and sticky conflicts in the rendered review.

## Status
| Item | Implemented | Automated verification | Manual verification pending | SharePoint dependency |
|---|---|---|---|---|
| Workspace selector, registry, URL routing | yes | `workspaceRegistry.test.js`, `AdminShell.test.jsx` (direct links, invalid params, flag off, EN/FR labels) | desktop/tablet/mobile look, back/forward, refresh | none |
| Legacy tab-label fix | yes | diff review | labels visible, bar scrolls on phone, everything else unchanged | none |
| Luanda views (Resumo, Entrevistas, Respostas, Qualidade, Campanhas) | yes (previous work) | unit and render tests | rendered review | lists must exist, real data untested |
| Luanda restructure: six sections, shared components, partial-failure/empty/loading states, responsive cards, Angola-time days, account-scoped filters (free text never stored), full-dataset quality flags, Equipa (factual), inferred late-sync label, dialog focus management, real PT/EN/FR | yes (delivery 2) | `delivery2.test.js`, `filterStore.test.js`, `delivery2.interaction.test.jsx` | rendered review, screenshots, real data | lists must exist |
| Business insights (17 themes), 11 cross tables, productivity averages, Excel exports with definition sheet | yes (delivery 3) | `insights/insights.test.js` (hand-computed), `insights.ui.test.jsx` | rendered review; **real-data validation of every figure** | needs real interviews |
| Interaction tests (focus, keyboard, history) | yes (jsdom + Testing Library installed) | `AdminShell.interaction.test.jsx`, `delivery2.interaction.test.jsx` | | |

## Not delivered / dependencies
- Role source replacing the hard-coded e-mail check of the legacy "Audities" tab, user management and a tamper-proof audit trail need a server or an approved role source. They are dependencies, not simulated controls.
- The shell is **not a security boundary**: SharePoint permissions enforce access. No Africell Secure Implementation Standard v3.0 compliance and no production readiness is claimed.

## Regression checklist for the user (pre-launch must behave as before)
Data tab (province cards, table, search, detail modal, Excel export, delete), Analytics charts, Audities (if you have it), Pendentes (sync diagnostics), language switch, mobile width. Capture before/after screenshots with `scripts/admin-screenshots.mjs` (needs Playwright and a sign-in state saved by you).

## Map view (`view=map`)
Retail interviews with a captured GPS fix, coloured by outlet type (Q13), with legend toggles, a type x municipality table and a click-card (brands seen, interviewer, accuracy, photo on demand, open full record). Respects the shared filters. Interviews without GPS are counted, not shown. Dashed outline = accuracy above 50 m.

## Map ("Mapa")
Card "Geographic distribution" built with Leaflet (`src/pages/admin/luanda/map/`). It maps the records left by the shared filter bar; extra map-only filters (operator, GPS accuracy, photo) narrow it further. Frontend filtering is a view aid, not authorization.
- **Locations**: clustered markers (retail = magenta store pin, customer = blue pin). **Density**: heat layer of collected surveys (not population, market share or coverage). **Operator presence**: donut markers split by the brands observed at the outlet.
- Selecting a marker opens a side panel (bottom sheet on phones) with photo, brands, fieldwork data and actions (open record, centre, copy coordinates), and draws the reported GPS accuracy as a circle in metres. Selection never moves the viewport.
- Basemaps: Light (OSM tiles, CSS-softened) and Standard (OSM). Tile failure shows a notice and keeps points visible.
- Limitations: only retail interviews carry GPS (customer survey has no location question); no municipality boundaries/choropleth or satellite layer; accuracy is the device-reported value, not proof of the outlet position.
