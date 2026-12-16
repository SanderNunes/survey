import { describe, it, expect } from 'vitest';
import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';
import { buildResultEnvelope } from '../../engine/resultEnvelope.js';
import { CUSTOMER_HAPPY, PHOTO_VALUE, RETAIL_HAPPY, resolveWith } from '../../testHelpers.js';
import { THEMES, computeGeography, computeTheme } from './themes.js';
import { computeCross, CROSS_SPECS, crossTab } from './crossTabs.js';
import { SMALL_N, tallyNumber } from './tally.js';
import { cellNumber, number } from './access.js';
import { fieldTeamRows } from '../fieldTeam.js';
import { crossSheets, metricSheets, teamSheets, workbookBytes } from './exportSheets.js';
import * as XLSX from 'xlsx';

const rec = (config, type, id, answers, extra = {}) => ({
  survey_id: id, survey_type: type, owner_id: 'o1', interviewer: 'Ana',
  started_at: '2026-12-15T10:00:00Z', completed_at: '2026-12-15T10:10:00Z',
  envelope: buildResultEnvelope(config, resolveWith(config, answers)), ...extra,
});
const C = (id, over = {}) => rec(customerSurveyConfig, 'luanda_customer', id, { ...CUSTOMER_HAPPY, ...over });
const R = (id, over = {}) => rec(retailSurveyConfig, 'luanda_retail', id, { ...RETAIL_HAPPY, gps: { status: 'captured', latitude: -8.8, longitude: 13.2, accuracy_m: 10, captured_at: '2026-12-15T10:00:00Z' }, branding: ['AFRICELL'], branding_photo: PHOTO_VALUE, outlet_type: 'KIOSK', ...over });
const theme = (id) => THEMES.find((t) => t.id === id);
const metric = (id, records, key) => computeTheme(theme(id), records).find((m) => m.id === key);
const row = (m, code) => m.rows.find((r) => r.code === code);

// Hand-computed customer fixture (all through the real engine).
// c1 happy: LUANDA, M, A25_34, known U+A, used U+A, voice U, data A.
// c2: Cazenga-like: municipality BELAS, F, A35_44, known U+A+M, used U only -> Africell known not used.
// c3: municipality LUANDA, M, A25_34, known U only, used U only, data NO_DATA, no accounts (NONE).
const c1 = C('c1');
const c2 = C('c2', { municipality: 'BELAS', sex: 'F', age_range: 'A35_44', known_operators: ['UNITEL', 'AFRICELL', 'MOVICEL'], used_operators: ['UNITEL'], main_voice_operator: 'UNITEL', main_data_operator: 'UNITEL', 'main_sim_reasons:UNITEL': ['CHEAP_CALLS'], 'satisfaction:UNITEL': 2, why_not_africell: ['POOR_COVERAGE'], payment_accounts: ['NONE'], why_no_afrimoney: ['PREFER_CASH'], rank_coverage: 'UNITEL' });
const c3 = C('c3', { known_operators: ['UNITEL'], used_operators: ['UNITEL'], main_voice_operator: 'UNITEL', main_data_operator: 'NO_DATA', 'main_sim_reasons:UNITEL': ['CHEAP_CALLS'], 'satisfaction:UNITEL': 4, payment_accounts: ['NONE'], why_no_afrimoney: ['PREFER_CASH'], rank_coverage: 'DONT_KNOW' });

describe('access', () => {
  it('numbers: unknown is null, never 0; zero stays 0', () => {
    const r = R('r');
    expect(number(r, 'sim_price:AFRICELL')).toBe(0);
    expect(number(r, 'sim_price:UNITEL')).toBeNull();
    expect(cellNumber(r, 'daily_sales:UNITEL', 'sims_sold')).toBeNull();
    expect(cellNumber(r, 'daily_sales:AFRICELL', 'sims_sold')).toBe(3);
  });
});

describe('customer themes (hand-computed)', () => {
  const recs = [c1, c2, c3];
  it('profile: municipality counts and base', () => {
    const m = metric('profile', recs, 'municipality');
    expect(m).toMatchObject({ base: 3, answered: 3, missing: 0, small: true });
    expect(row(m, 'LUANDA').count).toBe(2);
    expect(row(m, 'LUANDA').pct).toBe(66.7);
    expect(row(m, 'BELAS').ids).toEqual(['c2']);
  });
  it('main operator: NO_DATA is its own non-operator category', () => {
    const m = metric('main', recs, 'main_data_operator');
    expect(row(m, 'NO_DATA').nonOperator).toBe(true);
    expect(row(m, 'AFRICELL').count).toBe(1);
    expect(row(m, 'UNITEL').count).toBe(1);
  });
  it('multi-SIM counts operators used', () => {
    const m = metric('operators', recs, 'multi_sim');
    expect(row(m, '2').count).toBe(1);
    expect(row(m, '1').count).toBe(2);
  });
  it('satisfaction: base = users of the operator, mean is ordinal', () => {
    const m = metric('satisfaction', recs, 'satisfaction:UNITEL');
    expect(m.base).toBe(3);
    expect(m.mean).toBe(3.33); // (4+2+4)/3
    const a = metric('satisfaction', recs, 'satisfaction:AFRICELL');
    expect(a.base).toBe(1); // only c1 uses Africell
    expect(a.mean).toBe(5);
    expect(metric('satisfaction', recs, 'satisfaction:MOVICEL')).toMatchObject({ base: 0, answered: 0, mean: null });
  });
  it('Africell funnel and its eligible bases', () => {
    const s = metric('africell', recs, 'africell_status');
    expect(row(s, 'USES').count).toBe(1);
    expect(row(s, 'KNOWN_NOT_USED').count).toBe(1);
    expect(row(s, 'NOT_KNOWN').count).toBe(1);
    const why = metric('africell', recs, 'why_not_africell');
    expect(why).toMatchObject({ base: 1, answered: 1 }); // only c2 knows but does not use Africell
    const started = metric('africell', recs, 'why_started_africell');
    expect(started.base).toBe(1);
  });
  it('mobile-money adoption: any account other than "Nenhuma"; why-no-Afrimoney base excludes holders', () => {
    const a = metric('mobilemoney', recs, 'mm_adoption');
    expect(row(a, 'YES').count).toBe(1);
    expect(row(a, 'NO').count).toBe(2);
    const why = metric('mobilemoney', recs, 'why_no_afrimoney');
    expect(why.base).toBe(2);
    expect(row(why, 'PREFER_CASH').pct).toBe(100);
    expect(metric('mobilemoney', recs, 'cash_difficulties').base).toBe(1); // only c1 holds an eligible account
  });
  it('spend: data spend eligible only for data users', () => {
    expect(metric('spend', recs, 'data_spend').base).toBe(2); // c3 has NO_DATA
    expect(metric('spend', recs, 'voice_spend').base).toBe(3);
  });
  it('ranking: opinion-only Africell share excludes "Não sei"', () => {
    const m = metric('ranking', recs, 'rank_coverage');
    expect(m.answered).toBe(3);
    expect(m.opinionBase).toBe(2); // c3 said Não sei
    expect(m.africellOpinionPct).toBe(0);
    const d = metric('ranking', recs, 'rank_data_quality');
    expect(d.opinionBase).toBe(3);
    expect(d.africellOpinionPct).toBe(100);
  });
  it('multiple-choice percentages are of respondents and may exceed 100% in total', () => {
    const two = [C('a', { phone_type: ['SMARTPHONE', 'BUTTON'] }), C('b', { phone_type: ['SMARTPHONE'] })];
    const m = metric('profile', two, 'phone_type');
    expect(row(m, 'SMARTPHONE').pct).toBe(100);
    expect(row(m, 'BUTTON').pct).toBe(50);
  });
  it('ties are reported, "Não sei" never counts as a leader', () => {
    const m = metric('ranking', [C('a', { rank_coverage: 'UNITEL' }), C('b', { rank_coverage: 'AFRICELL' }), C('c', { rank_coverage: 'DONT_KNOW' }), C('d', { rank_coverage: 'DONT_KNOW' })], 'rank_coverage');
    expect(m.tiedTop.sort()).toEqual(['AFRICELL', 'UNITEL']);
  });
  it('empty dataset and small-sample warning', () => {
    const m = metric('profile', [], 'municipality');
    expect(m).toMatchObject({ base: 0, answered: 0, missing: 0, rows: [], small: true });
    const many = Array.from({ length: SMALL_N }, (_, i) => C(`m${i}`));
    expect(metric('profile', many, 'municipality').small).toBe(false);
  });
  it('retail records never leak into customer themes', () => {
    expect(metric('profile', [c1, R('r1')], 'municipality').base).toBe(1);
  });
});

describe('retail themes (hand-computed)', () => {
  const r1 = R('r1'); // airtime U+A, sims A; AFRICELL branding; recommends vouchers U, sims A
  const r2 = R('r2', { sim_operators: ['NONE'], airtime_operators: ['UNITEL'], 'daily_sales:UNITEL': { evc_band: 'B_10000_24999', sc_band: 'LT_5000' }, 'stockouts:UNITEL': ['NO'], recommend_sims: 'NONE', branding: ['UNITEL'], seller_municipality: 'BELAS' });
  const recs = [r1, r2];
  it('sales bands: eligible = sells airtime; NOT_SOLD is a visible non-operator row', () => {
    const evcU = metric('sales', recs, 'evc_band:UNITEL');
    expect(evcU.base).toBe(2);
    expect(row(evcU, 'B_5000_9999').count).toBe(1);
    const scU = metric('sales', recs, 'sc_band:UNITEL');
    expect(row(scU, 'NOT_SOLD').nonOperator).toBe(true);
    expect(metric('sales', recs, 'evc_band:MOVICEL').base).toBe(0);
  });
  it('SIMs sold and price: null stays unknown, 0 price is free', () => {
    const sold = metric('sales', recs, 'sims_sold:AFRICELL');
    expect(sold).toMatchObject({ base: 1, answered: 1, missing: 0 });
    expect(sold.stats).toEqual({ min: 3, median: 3, max: 3 });
    const price = metric('sales', recs, 'sim_price:AFRICELL');
    expect(price.zeroCount).toBe(1);
    expect(price.stats.min).toBe(0);
    expect(tallyNumber([{ survey_id: 'x' }], () => null)).toMatchObject({ answered: 0, missing: 1, stats: null });
  });
  it('recommendation reasons: base = outlets recommending an operator', () => {
    expect(metric('recommend', recs, 'recommend_reasons').base).toBe(2); // r2 still recommends vouchers (UNITEL)
    const sims = metric('recommend', recs, 'recommend_sims');
    expect(row(sims, 'NONE').nonOperator).toBe(true);
    expect(row(sims, 'AFRICELL').count).toBe(1);
  });
  it('Africell branding share among outlets that answered', () => {
    const b = metric('branding', recs, 'africell_branding');
    expect(row(b, 'YES').count).toBe(1);
    expect(row(b, 'YES').pct).toBe(50);
  });
  it('geography lists municipalities without interviews (counts only)', () => {
    const g = computeGeography([c1, c2, r1, r2]);
    const cust = g.find((x) => x.survey === 'luanda_customer');
    expect(cust.rows.find((r) => r.code === 'LUANDA').count).toBe(1);
    expect(cust.rows.find((r) => r.code === 'TALATONA').count).toBe(0);
    expect(g.find((x) => x.survey === 'luanda_retail').rows.find((r) => r.code === 'BELAS').count).toBe(1);
  });
});

describe('cross tables', () => {
  const recs = [c1, c2, c3];
  const spec = (id) => CROSS_SPECS.find((s) => s.id === id);
  it('municipality x main voice: counts, row base, row %, drill-down ids', () => {
    const t = computeCross(spec('municipality_x_voice'), recs);
    const luanda = t.rows.find((r) => r.code === 'LUANDA');
    expect(luanda.n).toBe(2);
    expect(luanda.cells.find((c) => c.code === 'UNITEL')).toMatchObject({ count: 2, pct: 100, ids: ['c1', 'c3'] });
    expect(t.both).toBe(3);
  });
  it('rows missing either dimension are excluded and counted', () => {
    const t = crossTab(recs, (r) => (r.survey_id === 'c1' ? null : { code: 'X', label: 'X' }), () => ({ code: 'Y', label: 'Y' }));
    expect(t).toMatchObject({ base: 3, both: 2, excluded: 1 });
  });
  it('voice operator x its own satisfaction', () => {
    const t = computeCross(spec('voice_x_satisfaction'), recs);
    const u = t.rows.find((r) => r.code === 'UNITEL');
    expect(u.n).toBe(3);
    expect(u.cells.find((c) => c.code === 4).count).toBe(2);
    expect(u.cells.find((c) => c.code === 2).count).toBe(1);
  });
  it('age x mobile money adoption and small-sample row warning', () => {
    const t = computeCross(spec('age_x_mm'), recs);
    const a = t.rows.find((r) => r.code === 'A25_34');
    expect(a.cells.find((c) => c.code === 'YES').count).toBe(1);
    expect(a.small).toBe(true);
  });
  it('customer and retail are never mixed', () => {
    const t = computeCross(spec('municipality_x_branding'), [c1, R('r1')]);
    expect(t.base).toBe(1);
    expect(t.rows.map((r) => r.code)).toEqual(['VIANA']);
  });
  it('recommended voucher operator x that operator EVC sales band', () => {
    const t = computeCross(spec('recvoucher_x_evc'), [R('r1')]);
    expect(t.rows[0].code).toBe('UNITEL');
    expect(t.rows[0].cells[0].code).toBe('B_5000_9999');
  });
  it('every spec runs on an empty dataset', () => {
    for (const s of CROSS_SPECS) expect(computeCross(s, [])).toMatchObject({ base: 0, rows: [] });
  });
});

describe('field team averages', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  const at = (id, iso) => ({ ...c1, survey_id: id, started_at: iso, completed_at: iso });
  it('per active day vs per calendar day (first to last, Luanda time)', () => {
    const rows = fieldTeamRows([at('a', '2026-12-14T09:00:00Z'), at('b', '2026-12-14T10:00:00Z'), at('c', '2026-12-17T09:00:00Z')], new Map(), now);
    expect(rows[0]).toMatchObject({ interviews: 3, activeDays: 2, avgPerActiveDay: 1.5, avgPerCalendarDay: 0.8 }); // 3 / 4 days
  });
  it('Luanda midnight: 23:30Z on the 14th is already the 15th', () => {
    const rows = fieldTeamRows([at('a', '2026-12-14T23:30:00Z'), at('b', '2026-12-15T10:00:00Z')], new Map(), now);
    expect(rows[0]).toMatchObject({ activeDays: 1, avgPerActiveDay: 2, avgPerCalendarDay: 2 });
  });
});

describe('exports carry their definition', () => {
  const t = (k) => k;
  const read = (bytes) => XLSX.read(bytes, { type: 'array' });
  it('metric workbook has data and a Definição sheet with base and filters', () => {
    const m = metric('profile', [c1, c2], 'municipality');
    const wb = read(workbookBytes(metricSheets(m, { t, title: 'Município', eligibility: 'todos', filters: 'Hoje' })));
    expect(wb.SheetNames).toEqual(['Dados', 'Definição']);
    const def = XLSX.utils.sheet_to_json(wb.Sheets['Definição'], { header: 1 });
    expect(def.flat()).toEqual(expect.arrayContaining(['Elegíveis (base)', 2, 'Hoje']));
  });
  it('cross and team workbooks', () => {
    const tbl = computeCross(CROSS_SPECS[0], [c1, c2, c3]);
    expect(read(workbookBytes(crossSheets(tbl, { t, title: 'x', filters: '' }))).SheetNames).toEqual(['Dados', 'Definição']);
    expect(read(workbookBytes(teamSheets(fieldTeamRows([c1], new Map()), { filters: '' }))).SheetNames).toEqual(['Dados', 'Definição']);
  });
});
