# Quality indicators (admin review)

Source: `src/surveys/quality/`. Page: `/home/survey/quality` (only when `VITE_LUANDA_SURVEYS_ENABLED=true`).
**Flags only.** A flag asks a person to look; nothing is rejected, edited or deleted. Revisits to the same outlet are legitimate, so duplicate flags say "possible".

## How it works
A admin or owner downloads the survey list from SharePoint (*Export to Excel*, or CSV/JSON) and loads the file in the page. The file is read **in the browser and kept in memory only**: nothing is uploaded or stored (automated check: `controls.test.js`). The page grants no access: it shows only what the loaded file contains, so it works before decision D12. A live query of SharePoint is deliberately **not built** until D12 defines a admin group (the lists are own-items-only for interviewers).
Rows that cannot be read (no `SurveyId`, broken `ResponsesJson`, invalid dates) are **listed**, never dropped; the same `SurveyId` with a different `PayloadHash` is reported as a conflict.

## Flags and thresholds (pilot defaults, decision D10, calibrate on pilot data)
| Flag | Rule | Why / false positives |
|---|---|---|
| `short_duration` | customer < 120 s, retail < 90 s | Possible skipped questions. A very experienced interviewer on a simple outlet can be fast. |
| `gps_missing` | retail without a captured fix | Exceptions are not allowed (D7), so this should not occur; indicates tampering or a bug. |
| `gps_low_accuracy` / `gps_accuracy_warning` | accuracy > 50 m / 26-50 m | Same limits as the capture screen (25/50 m). |
| `photo_missing` | retail without a photo reference | Required even for unbranded outlets. |
| `possible_duplicate_phone` | same seller phone in more than one retail interview, any interviewer | A genuine revisit or a shared phone. Lists the related survey ids. |
| `possible_duplicate_location` | two reliable fixes (accuracy ≤ 50 m) within 50 m (D10) | Adjacent kiosks. Poor fixes are never matched. |
| `impossible_travel` | > 500 m between consecutive interviews of one interviewer at > 120 km/h | GPS jitter is filtered by the 500 m minimum. |
| `overlapping_interviews` | an interviewer starts before the previous one ended | Two interviews at once. |
| `too_many_per_hour` | more than 8 completed interviews in a rolling hour per interviewer | Possible batch entry. |
| `straight_lining` | customer: same Likert score for all 3+ operators; retail: identical grid in every operator | Real answers can be uniform. |
| `collected_while_mode_unknown` | device could not confirm the campaign mode | Accepted but to be reviewed (ADR 4.7). |

The page also shows per-interviewer totals, % flagged and median duration, and a count by municipality (`quotaBalance`; targets appear only when quotas are supplied, D10). "Exportar sinalizados" writes an Excel file of the flagged records.

## Interview-time duplicate warning (retail, own device only)
On the review screen an amber warning appears if the same seller phone, or a reliable fix within 50 m, matches one of the **same interviewer's** earlier interviews. It never blocks "Concluir". Cross-interviewer duplicates cannot be seen on a device by design and are caught by the flags above.
To compare, the device keeps an **encrypted** `{phone, GPS}` signature for 30 days after an interview is synced and its payload purged (`DUP_SIGNATURE_RETENTION_DAYS = 30`, **confirmed by the project owner**; Legal/D9 can still change it, it is one constant), then drops it.

## Not covered
Submitted/synced/failed counts per device (SharePoint only holds delivered items), and live quota tracking, need the roles and quotas from D10/D12.

## Admin panel (live view)
`/home/admin`, tab **Luanda** (only when `VITE_LUANDA_SURVEYS_ENABLED` is on, and only for site owners): reads both survey lists straight from SharePoint with the admin's own sign-in (nothing stored), and offers a summary, a searchable records table with a detail view of each answer (labels, GPS, photo), the same quality dashboard as above, and **campaign mode control**. The file-import page stays as a fallback. A repeated `SurveyId` (SharePoint does not enforce uniqueness) is reported as a conflict, and unreadable rows are listed.

### Admin tab views (update)
Views: **Resumo** (totals, today/7 days, % flagged, interviews per day, by municipality and interviewer; each row applies a filter), **Registos** (sortable table with answer preview, flags, Excel export of the filtered rows), **Respostas** (pick a question, see counts and % per answer; click a bar to list those interviews), **Qualidade**, **Campanhas**. One shared filter bar (survey, date presets, municipality, interviewer, flagged only, search inside answers) applies to all views and is remembered for the browser session. The record detail has previous/next (arrow keys), search inside the record, copy id, map link and the photo inline. The pre-launch tabs, analytics, charts and tables are unchanged.
