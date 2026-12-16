# Luanda Market Survey — Traceability matrix (v1 DRAFT)

Source: `Luanda Market Survey – Final Questionnaires 2.docx`. Portuguese labels are **proposed translations of the English source and need Marketing approval** (D13). Codes are stable identifiers; labels may be reworded without changing codes. Option order follows the source.

Legend — type: SC single choice, MC multiple choice, TXT text, NUM numeric, LIK Likert 1–5, GRID per-operator grid, GPS, PHOTO. `X` = mutually exclusive option. `⟲` = repeated per operator. `★` = may be derived. "Outro" always requires a free-text field.

Operator codes: `UNITEL`, `AFRICELL`, `MOVICEL`. Spend bands (Customer Q11/Q12): `LT_1000` "Menos de 1.000 Kz", `B_1000_2999` "1.000–2.999 Kz", `B_3000_4999` "3.000–4.999 Kz", `B_5000_9999` "5.000–9.999 Kz", `B_10000_19999` "10.000–19.999 Kz", `GTE_20000` "20.000 Kz ou mais", `DONT_KNOW` "Não sei" (Q12 in source lists the same bands with "Don't know").

## Part 1 — Customer survey (`luanda_customer`, version 1)

### A — Localização e perfil
| Q | Id | Pergunta (PT, proposed) | Type | Options (code → label) | Asked to / rule | Validation |
|---|---|---|---|---|---|---|
| 1 | `municipality` | Município | SC | LUANDA Luanda; BELAS Belas; CACUACO Cacuaco; CAZENGA Cazenga; KILAMBA_KIAXI Kilamba Kiaxi; TALATONA Talatona; VIANA Viana; OTHER Outro (especificar) | All | required; OTHER ⇒ text required |
| 2 | `neighbourhood` | Bairro | TXT | open | All | required, 2–80 chars |
| 3 | `sex` | Sexo | SC | M Masculino; F Feminino | All | required |
| 4 | `age_range` | Faixa etária | SC | A16_24 16–24; A25_34 25–34; A35_44 35–44; A45_54 45–54; A55_PLUS 55 ou mais | All | required; 16–17 handling per D9 |
| 5 | `phone_type` | Que tipo de telemóvel tem? | MC | SMARTPHONE Smartphone; BUTTON Telemóvel de botões | All | ≥1; **no other options** |

### B — Operadoras móveis
| Q | Id | Pergunta | Type | Options | Asked to / rule | Validation |
|---|---|---|---|---|---|---|
| 6 | `known_operators` | Que operadoras móveis conhece? | MC | UNITEL, AFRICELL, MOVICEL | All | ≥1 recommended (D14); **no other options** |
| 7 | `used_operators` | Que operadoras móveis utiliza? | MC | UNITEL, AFRICELL, MOVICEL | All | ≥1; **Q7 ⊆ Q6**: mismatch ⇒ soft warning, interviewer corrects (D14) |
| 8 | `main_voice_operator` | Qual a operadora do seu SIM principal para chamadas? | SC | operators selected in Q7 only | Q7 count ≥2; else ★ = the single Q7 operator | value ∈ Q7 |
| 9 | `main_data_operator` | Qual a operadora do seu SIM principal para dados? | SC | operators in Q7 + NO_DATA "Não utilizo dados móveis" | Q7 count ≥2; else per **D2** (default pending: ask "Utiliza dados móveis? Sim/Não", `uses_mobile_data`, then ★) | value ∈ Q7 ∪ {NO_DATA} |
| 10 | `main_sim_reasons:{op}` ⟲ | Porque é que a [operadora] é o seu SIM principal? | MC | CHEAP_CALLS Chamadas mais baratas; CHEAP_DATA Dados mais baratos; NETWORK_QUALITY Qualidade da rede; FAST_INTERNET Internet mais rápida; WIDE_COVERAGE Ampla cobertura; ONLY_NETWORK Única rede na minha zona; MANY_DATA_PACKAGES Muitos pacotes de dados; MANY_PROMOS Muitas promoções; BRAND_IMAGE Imagem da marca; FRIENDS_FAMILY Amigos e família usam; OTHER Outro | All. One instance per **distinct** operator among Q8 and Q9 (dedupe); if voice and data differ, asked once for each. NO_DATA is not an operator | ≥1; OTHER ⇒ text. **10 reasons + Outro** |
| 11 | `voice_spend` | Quanto gasta por mês em chamadas no seu SIM principal? | SC | spend bands (7 incl. DONT_KNOW) | All | bound to Q8 operator; invalidated if Q8 changes |
| 12 | `data_spend` | Quanto gasta por mês em dados no seu SIM principal de dados? | SC | spend bands (7 incl. DONT_KNOW) | Mobile data users (Q9 ≠ NO_DATA, and `uses_mobile_data` ≠ no) | bound to Q9 operator; invalidated if Q9 changes |
| 13 | `satisfaction:{op}` ⟲ | Quão satisfeito está com o seu SIM [operadora]? | LIK | 1 Muito insatisfeito; 2 Insatisfeito; 3 Neutro; 4 Satisfeito; 5 Muito satisfeito | One per operator in Q7 | required per operator |
| 14 | `why_not_africell` | Porque não utiliza a Africell? | MC | POOR_COVERAGE Fraca cobertura onde vivo ou trabalho; POOR_NETWORK Fraca qualidade da rede; SLOW_INTERNET Internet lenta; EXPENSIVE_CALLS Chamadas caras; EXPENSIVE_DATA Dados caros; FRIENDS_OTHER_NET Amigos e família usam outra rede; HARD_VOUCHERS Difícil encontrar vouchers; HARD_SIM Difícil encontrar um SIM; KEEP_NUMBER Não quero mudar de número; POOR_SERVICE Mau atendimento ao cliente; NEVER_THOUGHT Nunca pensei nisso; OTHER Outro | Africell ∈ Q6 and ∉ Q7 | ≥1; OTHER ⇒ text. 11 reasons + Outro |
| 15 | `why_started_africell` | Porque começou a utilizar a Africell? | MC | CHEAP_CALLS; NETWORK_QUALITY; CHEAP_DATA; FAST_INTERNET; WIDE_COVERAGE; BRAND_IMAGE; FRIENDS_FAMILY; MANY_PROMOS; FREE_SIM SIM grátis; PROMOTER_RECOMMENDED Recomendado por promotor ou agente de rua; OTHER | Africell ∈ Q7 | ≥1; OTHER ⇒ text. 10 reasons + Outro |

### C — Recargas e ofertas
| Q | Id | Pergunta | Type | Options | Rule | Validation |
|---|---|---|---|---|---|---|
| 16 | `topup_methods` | Como compra os seus vouchers / recargas? | MC | EVC Recarga electrónica (EVC); EMIS EMIS (ATM Multicaixa, Multicaixa Express ou app do banco); USSD USSD; DEALER Revendedor; SCRATCH_CARD Cartão de raspar físico; OTHER Outro | All | ≥1 |
| 17 | `offer_channels` | Como toma conhecimento de ofertas, promoções e novos produtos? | MC | TV; RADIO Rádio; FACEBOOK; WHATSAPP; INSTAGRAM; TIKTOK; BILLBOARDS Painéis publicitários; PROMOTERS Promotores; STREET_AGENTS Agentes de rua; OPERATOR_SMS SMS da operadora; SHOP_KIOSK Loja ou quiosque; FRIENDS_FAMILY Amigos e família; OTHER | All | ≥1; 12 channels + Outro |

### D — Dinheiro móvel
| Q | Id | Pergunta | Type | Options | Rule | Validation |
|---|---|---|---|---|---|---|
| 18 | `payment_accounts` | Que contas de dinheiro móvel ou pagamento tem? | MC `X` | AFRIMONEY Afrimoney; UNITEL_MONEY Unitel Money; E_KWANZA e-Kwanza; MULTICAIXA_EXPRESS Multicaixa Express; NONE Nenhuma | All | NONE exclusive |
| 19 | `why_no_afrimoney` | Porque não tem uma conta Afrimoney? | MC | FEW_AGENTS Poucos/nenhuns pontos de agente; NO_MM Não uso dinheiro móvel; PREFER_OTHER Prefiro outro serviço; NOT_RELIABLE Não é fiável; PREFER_CASH Prefiro dinheiro vivo; CHARGES Não quero pagar taxas; DONT_KNOW_HOW Não sei como abrir; OTHER | AFRIMONEY ∉ Q18 (even if other accounts selected, incl. NONE) | ≥1; OTHER ⇒ text. 7 + Outro |
| 20 | `cash_difficulties` | Tem dificuldades com depósito ou levantamento? Quais? | MC `X` | NONE Sem dificuldades; FEW_AGENTS Poucos ou nenhuns pontos de agente; DELAYS Atrasos; NO_EFLOAT O agente não tem e-float (depósito); NO_CASH O agente não tem dinheiro (levantamento); OTHER | Account holders: Q18 contains ≥1 account ≠ NONE — **exact eligibility per D3** (e.g. Multicaixa Express alone) | ≥1; NONE exclusive; OTHER ⇒ text. **No added options** |

### E — Ranking das operadoras ("Qual a melhor operadora para…?")
Single choice each; options `UNITEL`, `AFRICELL`, `MOVICEL`, `DONT_KNOW` "Não sei". Asked to all; each independently required.
| Q | Id | Atributo |
|---|---|---|
| 21 | `rank_voice_quality` | Qualidade de voz |
| 22 | `rank_data_quality` | Qualidade de dados |
| 23 | `rank_coverage` | Cobertura |
| 24 | `rank_cheapest_calls` | Chamadas mais baratas |
| 25 | `rank_cheapest_data` | Dados mais baratos |
| 26 | `rank_voucher_access` | Facilidade de acesso a vouchers |
| 27 | `rank_mm_agent_access` | Facilidade de acesso a agentes de dinheiro móvel |
| 28 | `rank_customer_service` | Melhor atendimento ao cliente |

## Part 2 — Retail outlet survey (`luanda_retail`, version 1)
EVC = recarga electrónica, SC = cartão de raspar. Sales bands (EVC and SC): `NOT_SOLD` "Não vende"; `LT_5000` "Menos de 5.000 Kz"; `B_5000_9999`; `B_10000_24999`; `B_25000_49999`; `B_50000_99999`; `GTE_100000` "100.000 Kz ou mais". (Whether "sells but zero today" needs its own value is **D8**.)

### A — Recargas e cartões SIM
| Q | Id | Pergunta | Type | Options | Rule | Validation |
|---|---|---|---|---|---|---|
| 1 | `airtime_operators` | Recargas de que operadoras vende? | MC `X` | UNITEL, AFRICELL, MOVICEL, NONE Nenhuma | All | NONE exclusive |
| 2 | `sim_operators` | Cartões SIM de que operadoras vende? | MC `X` | UNITEL, AFRICELL, MOVICEL, NONE Nenhuma | All | NONE exclusive |
| 3 | `daily_sales:{op}` ⟲ | Quais são as vendas diárias de cada operadora? | GRID | per operator: `evc_band`, `sc_band` (sales bands), `sims_sold` (int ≥0) | One row per operator in union(Q1, Q2), **excluding NONE**. Show EVC/SC columns only if operator in Q1; SIM count only if in Q2 | all applicable cells required; ints 0–9999 |
| 4 | `sim_price:{op}` ⟲ | Qual o preço de venda de cada SIM? | NUM | Kz amount (0 = grátis) | Each operator in Q2 (granularity per **D4**) | integer 0–100000 |
| 5 | `sc_stock:{op}` ⟲ | Que denominações de cartões de raspar tem em stock agora? | MC `X` | per operator: official denominations (**D5, not invented**) + NONE_IN_STOCK "Sem stock" | Outlets that sell SC (operator has SC band ≠ NOT_SOLD, or operator in Q1); checked by enumerator | NONE_IN_STOCK exclusive per operator |
| 6 | `stockouts:{op}` ⟲ | Nos últimos 7 dias ficou sem algum destes? | MC `X` | NO Não; EVC; SC; SIMS | Per operator sold (union Q1/Q2) | NO exclusive; **original options kept**; mismatch with products sold = soft warning only (D14) |

### B — Recomendação
| Q | Id | Pergunta | Type | Options | Rule |
|---|---|---|---|---|---|
| 7 | `recommend_vouchers` | Que operadora recomenda aos clientes para vouchers? | SC | UNITEL, AFRICELL, MOVICEL, NONE Não recomendo | All |
| 8 | `recommend_sims` | Que operadora recomenda aos clientes para SIMs? | SC | UNITEL, AFRICELL, MOVICEL, NONE Não recomendo | All |
| 9 | `recommend_reasons` | Porque as recomenda? | MC | NETWORK_QUALITY Qualidade da rede; WIDER_COVERAGE Maior cobertura; INTERNET_SPEED Velocidade da internet; CHEAPER_DATA Dados mais baratos; CHEAPER_CALLS Chamadas mais baratas; BETTER_MARGIN Melhor comissão ou margem; ALWAYS_IN_STOCK Sempre em stock; BRAND_AMBASSADOR Embaixador da marca da operadora; OTHER Outro | Q7 or Q8 ≠ NONE. **One combined question** (D6) |

### C — Dinheiro móvel e dados do ponto de venda
| Q | Id | Pergunta | Type | Options | Rule |
|---|---|---|---|---|---|
| 10 | `mm_services` | Que serviços de dinheiro móvel oferece? | MC `X` | AFRIMONEY, UNITEL_MONEY, E_KWANZA, NONE Nenhum | All |
| 11 | `seller_phone`, `seller_municipality`, `seller_neighbourhood` | Telefone do vendedor, município e bairro | TXT ×3 | phone regex `^9\d{8}$`; municipality = Customer Q1 list (D10 to confirm); bairro text | All; stored separately |
| 12 | `gps` | Localização GPS | GPS | `{latitude, longitude, accuracy_m, captured_at, status, exception_reason}` | All; required; thresholds per campaign (D7) |
| 13 | `outlet_type` | Tipo de ponto de venda | SC | SHOP Loja; CANTINA Cantina; KIOSK Quiosque; BANCA Banca; ROULOTTE Roulotte; STREET_VENDOR Vendedora ambulante (zungueira); OTHER Outro | All; OTHER ⇒ text |
| 14 | `branding` + `branding_photo` | Marca visível no ponto de venda (observado) | MC `X` + PHOTO | UNITEL, AFRICELL, MOVICEL, NONE Nenhuma; photo | All; photo required **including unbranded**; NONE exclusive |

## Cross-cutting rules
- Every answer stores `{code, label_at_collection}`; analysis uses codes.
- Resolution order and reconciliation: see plan Phase 1. Answers bound to an operator (Q10–Q13 customer; Q3–Q6 retail) are removed when the operator leaves the controlling answer (T06, T37).
- Soft warnings (never block): Q7 ⊄ Q6; Retail Q6 vs products sold.
- Audio recording: **disabled** (D11). No audio question exists in either source questionnaire.

## Open points affecting this matrix
D2 (Customer Q9 data-use gap), D3 (Q20 eligibility), D4 (Retail Q4 granularity), D5 (Retail Q5 denominations), D6 confirm (Retail Q9), D8 (zero vs not sold), D9 (16–17), D10 (municipality list for retail, quotas), D13 (approve labels/codes).
