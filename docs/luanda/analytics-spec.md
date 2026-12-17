# Luanda Market Survey: analytics specification (admin, "Análise" and "Equipa")

Status: implemented and unit/jsdom tested on hand-computed fixtures. **Not yet validated on real interviews** (no SharePoint data exists yet). Review this file before trusting any number. Code: `src/surveys/admin/insights/`, `src/surveys/admin/fieldTeam.js`.

## Rules that apply to every figure
- **Among the interviewed, never market share.** The sample is not weighted, no quotas exist (D10), and sampling is unspecified. Every analysis screen says so.
- Each metric shows **base** (eligible interviews of that questionnaire in the current filters), **answered**, and **missing** = base - answered. Stored interviews cannot tell "not asked" from "not answered", so both are one bucket, "sem resposta ou não aplicável". Eligibility is stated on the card.
- Percentages are over **answered**. Multiple-choice percentages are of respondents, so a card can add up to more than 100%.
- **n < 30 (`SMALL_N`)**: the card is labelled "descriptive only". This is a presentation rule, not a significance test.
- Numbers: unanswered is `null`, never 0. A SIM price of 0 is "free" and counted as such.
- **Tied leaders** are labelled "empate". "Não sei", "Nenhuma", "Não vende", "Sem stock" and "Não utilizo dados" are shown as grey non-operator rows and never count as a leader.
- **Single-operator respondents:** when someone uses one operator, Q8 and Q9 are filled in by the questionnaire (stored under `autofilled`). Analysis counts these, because it is a real fact about them.
- Quality flags never remove interviews from analysis. Filters decide what is analysed; flags are prompts for review.
- Every bar and cell opens the matching interviews in "Entrevistas" (audit trail). Exports are built in the browser, carry a "Definição" sheet (base, eligibility, filters, time) and are visible only to admins through the existing SharePoint permissions. Free-text search is never written into exports; only "pesquisa de texto activa".
- Days and periods follow **Africa/Luanda** time.

## Customer themes (base = customer interviews)
| Theme | Metric (question) | Eligible | Notes |
|---|---|---|---|
| Perfil | municipality (P1), sex (P3), age band (P4), phone type (P5, multi) | all | |
| Operadoras | known (P6), used (P7), number of operators used | all / answered P7 | multi-SIM = count of operators in P7 |
| Principal | main voice (P8), main data (P9) | all | P9 "Não utilizo dados" is a separate non-operator row |
| Motivos | main-SIM reasons per operator (P10, multi) | main voice or data operator is that operator | "Outro" text not analysed |
| Satisfação | satisfaction 1-5 per operator (P13) | uses that operator (P7) | mean shown as ordinal and descriptive |
| Africell | status (P6 x P7): knows and uses / knows not uses / not known / uses but not listed as known (to review); why not (P14); why started (P15) | all answered P6+P7 / knows Africell and does not use / uses Africell | |
| Recargas | top-up (P16), offer channels (P17) | all | |
| Gasto declarado | voice band (P11), data band (P12) | all / data users (P9 not "Não utilizo dados") | bands only: no mean, no total, "Não sei" separate |
| Dinheiro móvel | holds any account (P18 other than "Nenhuma"), accounts (P18), why no Afrimoney (P19), cash difficulties (P20) | all / answered P18 and no Afrimoney / holds a P20-qualifying account (`Q20_ELIGIBLE_ACCOUNTS`) | adoption is holding an account, **not** usage |
| Perceção | 8 "best operator" questions (P21-P28) | all | Africell share also shown among respondents with an opinion (excludes "Não sei") |

## Retail themes (base = retail interviews)
| Theme | Metric (question) | Eligible | Notes |
|---|---|---|---|
| Pontos de venda | municipality (P11), outlet type (P13), airtime operators (P1), SIM operators (P2) | all | "Nenhum" = does not sell |
| Vendas declaradas | EVC and scratch-card band per operator (P3), SIMs sold per day (P3), SIM price (P4) | sells that operator's airtime / SIMs | self-reported; "Não vende" visible; min / median / max only |
| Rupturas | stock-outs per operator (P6, multi) | sells that operator's airtime or SIMs | |
| Recomendação | vouchers (P7), SIMs (P8), reasons (P9) | all / all / recommends an operator | |
| Dinheiro móvel | services offered (P10) | all | |
| Visibilidade | brands observed (P14), Africell branding yes/no | all / answered P14 | the photo is evidence and is not analysed |
| Distribuição das entrevistas | interviews per municipality against the full list | | counts only: **not** network coverage, no targets |
Scratch-card denominations (P5) are not analysed: provisional denominations (D5) are loaded but not yet analysed.

## Cross-analysis (row % over the row base = interviews with both answers; rows under 30 flagged)
municipality x main voice operator; age band x main voice operator; main voice operator x satisfaction with that operator; main voice operator x voice spend; main data operator x data spend (the data band is tied to the data operator, so the data row uses the data operator); age band x holds a mobile-money account; sex x holds a mobile-money account; municipality x Africell branding (retail); recommended voucher operator x that operator's reported EVC band (retail); Africell branding x operator recommended for vouchers; Africell branding x operator recommended for SIMs. Customer and retail data are never mixed in one table. Interviews missing either answer are excluded and the count is shown.

## Equipa (field team)
Grouped by stable `owner_id` (not by name; the latest non-empty name is shown). Interviews, today, active days, **average per active day** (interviews / days with at least one interview) and **average per calendar day** (interviews / every day from the person's first to last interview, inclusive, Angola time), unique flagged interviews and % (not flag count), median duration (unknown stays "—"), last interview. Descriptive only: no ranking, no targets, no quality score; a flag asks a person to review and is not a conclusion about the interviewer.

## Assumptions for the owner to confirm
1. Adoption = holds at least one account other than "Nenhuma".
2. Satisfaction mean as an ordinal, descriptive figure.
3. Small-sample threshold 30.
4. Not-asked and not-answered share one bucket.
5. Calendar-day window runs from the interviewer's first to last interview.
6. Single-operator respondents count towards "main operator".

## Not verified
Real interviews in SharePoint (volumes, paging, performance with thousands of records), rendered layout, and the business meaning of any figure with Marketing.
