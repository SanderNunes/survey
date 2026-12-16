# UAT script (Marketing acceptance)

Run on real fieldwork phones, signed in as an interviewer test account, with the Luanda flags on in a **test build**. Use clearly fake outlets (seller phone `900000000`, municipality/bairro "TESTE") and delete the test items afterwards. Record Pass/Fail, tester and date; every failure becomes a ticket.
Traces: questions to `traceability.md`, automated cover to `tests.md` (T-ids). UAT confirms the **experience and wording**; the rules are already unit-tested.
Preconditions: SharePoint lists created per `sharepoint-setup.md`, decisions D2, D3, D5, D13 answered (see "Blocked until" below).

## A. Customer questionnaire (28 questions, Portuguese)
| # | Scenario | Expected | T-id | Result |
|---|---|---|---|---|
| A1 | Knows and uses Unitel + Africell | Q8 and Q9 asked; Q10 once per distinct main operator; Q13 for both | T04, T05 | |
| A2 | Uses only one operator | Q8 and Q9 auto-filled; no duplicate question | T02 | |
| A3 | Single operator, no mobile data | Q9 "Não uso dados móveis" (per D2), Q12 hidden | T03 | |
| A4 | Knows Africell, does not use it | Q14 asked, Q15 not | traceability Q14/Q15 | |
| A5 | Uses Africell | Q15 asked, Q14 not | | |
| A6 | Selects "Nenhuma" in Q18, then another option | "Nenhuma" cleared; reverse also works | T07 | |
| A7 | No Afrimoney selected | Q19 shown | T08 | |
| A8 | Change Q7 after answering Q10-Q13 | Dependent answers removed, review shows no stale answers | T06, T37 | |
| A9 | Q7 includes an operator missing from Q6 | Amber warning, can still continue | T47 | |
| A10 | Age 16-24, respondent aged 16-17 | Interview proceeds normally (16-17 allowed, D9); consent text appears only once Legal supplies it | D9 | |
| A11 | Review screen | Answers shown with labels (not codes), "Editar" returns to the right question | | |
| A12 | Wording | Every question and option matches the approved Portuguese document | D13 | |

## B. Retail questionnaire (14 questions)
| # | Scenario | Expected | T-id | Result |
|---|---|---|---|---|
| B1 | Sells airtime and SIMs for two operators | One card per operator; Q4 price per SIM operator; Q5/Q6 per operator | T12 | |
| B2 | Airtime only | No SIM count or price | T09 | |
| B3 | SIMs only | No EVC/SC columns, Q5 hidden | T10 | |
| B4 | Sells neither | Q3-Q6 skipped, interview completes | T11 | |
| B5 | Scratch-card stock | Only approved denominations plus "Sem stock", exclusive | T43, D5 | |
| B6 | Seller phone | Numeric keypad, `9XXXXXXXX` only, 9 digits | | |
| B7 | GPS granted outdoors | Captured, accuracy shown green (≤ 25 m) | T13 | |
| B8 | GPS indoors | 26-50 m amber warning; > 50 m blocks until recaptured | T13 | |
| B9 | GPS denied / airplane mode | Denied: clear message and retry; airplane mode still captures | T13 | |
| B10 | Photo | Camera opens, retake and remove work, a large photo is resized, "Nenhuma" branding still needs a photo | T14 | |
| B11 | Same seller phone again | Amber "possível duplicado" on review, can still finish | | |

## C. Offline, resume and identity
| # | Scenario | Expected | T-id | Result |
|---|---|---|---|---|
| C1 | Finish an interview with no network | "Guardado no dispositivo" | T15 | |
| C2 | Close the browser mid-interview and reopen | Resume offer with all answers and the photo | T16, T26 | |
| C3 | Reconnect | Status goes to "Sincronizado" in about a minute; item and attachment present in SharePoint | T15-T20 | |
| C4 | Kill the tab during sync, reopen | One item only (same SurveyId) | T17, T19, T45 | |
| C5 | Second account on the same phone | Sees only a count, cannot open the first account's records | T31 | |
| C6 | Campaign `Mode = paused` and reconnect | New interview blocked with a clear message; draft can still be finished; pending items still sync | T40 | |
| C7 | No online sign-in for more than 72 h | New interview blocked; saved interviews stay | T28, T32 | |
| C8 | Almost full phone storage | Clear message, nothing lost | T29, T44 | |
| C9 | "Exportar pendentes" | File downloads after the plaintext warning | T41 | |
| C10 | Cabinda/Namibe form | Opens and saves exactly as before | T22 | |

## D. Admin
| # | Scenario | Expected | Result |
|---|---|---|---|
| D1 | Load an Excel export of the test items into `/home/survey/quality` | Counts and flagged list appear; nothing is sent (check the browser network tab) | |
| D2 | Hand-made short, duplicate-phone and low-GPS test rows | Each is flagged with the right message | |
| D3 | Corrupt a `ResponsesJson` cell | Row listed as unreadable, not dropped | |

## Blocked until
D2 (single-operator data question), D3 (Q20 eligibility), D5 (scratch-card denominations, blocks B5), D9 consent text (Legal), D13 (label approval, blocks A12).

## Sign-off
Marketing representative: ______ Date: ______ Result: accepted / accepted with listed defects / rejected.
