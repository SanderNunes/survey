// Cross-analysis of two single-valued dimensions. Row % uses the row base (interviews that
// answered BOTH dimensions). Customer and retail data are never mixed in one table.
import { cell, codeOf, codesOf, single } from './access.js';
import { SMALL_N } from './tally.js';
import { CUSTOMER, OPS, RETAIL } from './themes.js';

const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : null);

/** rowGet/colGet(rec) -> {code,label,labelKey?} | null */
export function crossTab(records, rowGet, colGet) {
  const rowsMap = new Map(); const colTotals = new Map();
  let both = 0;
  for (const r of records) {
    const a = rowGet(r); const b = colGet(r);
    if (!a || !b) continue;
    both += 1;
    const row = rowsMap.get(String(a.code)) ?? { code: a.code, label: a.label, labelKey: a.labelKey, n: 0, cells: new Map() };
    row.n += 1;
    const c = row.cells.get(String(b.code)) ?? { code: b.code, count: 0, ids: [] };
    c.count += 1; c.ids.push(r.survey_id);
    row.cells.set(String(b.code), c);
    rowsMap.set(String(a.code), row);
    const ct = colTotals.get(String(b.code)) ?? { code: b.code, label: b.label, labelKey: b.labelKey, count: 0 };
    ct.count += 1; colTotals.set(String(b.code), ct);
  }
  const cols = [...colTotals.values()].sort((x, y) => String(x.code).localeCompare(String(y.code), undefined, { numeric: true }));
  const rows = [...rowsMap.values()].sort((x, y) => y.n - x.n || String(x.label).localeCompare(String(y.label))).map((row) => ({
    code: row.code, label: row.label, labelKey: row.labelKey, n: row.n, small: row.n < SMALL_N,
    cells: cols.map((col) => { const c = row.cells.get(String(col.code)); return { code: col.code, count: c?.count ?? 0, pct: pct(c?.count ?? 0, row.n), ids: c?.ids ?? [] }; }),
  }));
  return { base: records.length, both, excluded: records.length - both, rows, cols };
}

const yesNo = (v) => (v === null ? null : v ? { code: 'YES', labelKey: 'yes' } : { code: 'NO', labelKey: 'no' });
const adoption = (r) => { const a = codesOf(r, 'payment_accounts'); return a ? yesNo(a.some((c) => c !== 'NONE')) : null; };
const africellBrand = (r) => { const b = codesOf(r, 'branding'); return b ? yesNo(b.includes('AFRICELL')) : null; };
const opOnly = (v) => (v && OPS.includes(v.code) ? v : null);
const mainVoice = (r) => single(r, 'main_voice_operator');
const mainData = (r) => single(r, 'main_data_operator');

export const CROSS_SPECS = [
  { id: 'municipality_x_voice', survey: CUSTOMER, row: (r) => single(r, 'municipality'), col: mainVoice },
  { id: 'age_x_voice', survey: CUSTOMER, row: (r) => single(r, 'age_range'), col: mainVoice },
  { id: 'voice_x_satisfaction', survey: CUSTOMER, row: (r) => opOnly(mainVoice(r)), col: (r) => { const v = codeOf(r, 'main_voice_operator'); return OPS.includes(v) ? single(r, `satisfaction:${v}`) : null; } },
  { id: 'voice_x_voice_spend', survey: CUSTOMER, row: (r) => opOnly(mainVoice(r)), col: (r) => single(r, 'voice_spend') },
  { id: 'data_x_data_spend', survey: CUSTOMER, row: (r) => opOnly(mainData(r)), col: (r) => single(r, 'data_spend') },
  { id: 'age_x_mm', survey: CUSTOMER, row: (r) => single(r, 'age_range'), col: adoption },
  { id: 'sex_x_mm', survey: CUSTOMER, row: (r) => single(r, 'sex'), col: adoption },
  { id: 'municipality_x_branding', survey: RETAIL, row: (r) => single(r, 'seller_municipality'), col: africellBrand },
  { id: 'recvoucher_x_evc', survey: RETAIL, row: (r) => opOnly(single(r, 'recommend_vouchers')), col: (r) => { const v = codeOf(r, 'recommend_vouchers'); return OPS.includes(v) ? cell(r, `daily_sales:${v}`, 'evc_band') : null; } },
  { id: 'branding_x_recvoucher', survey: RETAIL, row: africellBrand, col: (r) => single(r, 'recommend_vouchers') },
  { id: 'branding_x_recsim', survey: RETAIL, row: africellBrand, col: (r) => single(r, 'recommend_sims') },
];

export function computeCross(spec, records) {
  return { id: spec.id, survey: spec.survey, ...crossTab(records.filter((r) => r.survey_type === spec.survey), spec.row, spec.col) };
}
