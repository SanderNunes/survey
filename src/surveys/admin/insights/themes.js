// Business themes: which questions feed each, who is eligible, how answers are counted.
// Pure. Every figure is "among the interviewed", never market share. Mapped to question ids in
// docs/luanda/analytics-spec.md.
import { customerSurveyConfig, Q20_ELIGIBLE_ACCOUNTS } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';
import { cell, cellNumber, codeOf, codesOf, multi, number, questionNumber, questionText, single } from './access.js';
import { likertMean, tallyMulti, tallyNumber, tallySingle } from './tally.js';

export const OPS = ['UNITEL', 'AFRICELL', 'MOVICEL'];
const OP_NAME = { UNITEL: 'Unitel', AFRICELL: 'Africell', MOVICEL: 'Movicel' };
export const CUSTOMER = 'luanda_customer';
export const RETAIL = 'luanda_retail';
const CONFIG = { [CUSTOMER]: customerSurveyConfig, [RETAIL]: retailSurveyConfig };

const has = (arr, c) => Array.isArray(arr) && arr.includes(c);
const mainOps = (r) => [codeOf(r, 'main_voice_operator'), codeOf(r, 'main_data_operator')].filter((c) => OPS.includes(c));
const saleOps = (r) => OPS.filter((o) => has(codesOf(r, 'airtime_operators'), o) || has(codesOf(r, 'sim_operators'), o));
const isOp = (code) => OPS.includes(code);

const S = (id, survey, qid, extra = {}) => ({ id, kind: 'single', survey, qid, get: (r) => single(r, qid), ...extra });
const M = (id, survey, qid, extra = {}) => ({ id, kind: 'multi', survey, qid, get: (r) => multi(r, qid), ...extra });

/** Specs per theme. `eligibleKey` is an i18n key under luanda.admin.insights.elig. */
function customerThemes() {
  const perOp = (f) => OPS.map(f);
  return [
    { id: 'profile', survey: CUSTOMER, metrics: [
      S('municipality', CUSTOMER, 'municipality'), S('sex', CUSTOMER, 'sex'), S('age_range', CUSTOMER, 'age_range'), M('phone_type', CUSTOMER, 'phone_type'),
    ] },
    { id: 'operators', survey: CUSTOMER, metrics: [
      M('known_operators', CUSTOMER, 'known_operators'),
      M('used_operators', CUSTOMER, 'used_operators'),
      { id: 'multi_sim', kind: 'single', survey: CUSTOMER, qid: 'used_operators', titleKey: 'multiSim', eligibleKey: 'answeredUsed',
        get: (r) => { const u = codesOf(r, 'used_operators'); if (!u) return null; const n = u.filter(isOp).length; return { code: String(n), label: String(n) }; } },
    ] },
    { id: 'main', survey: CUSTOMER, metrics: [
      S('main_voice_operator', CUSTOMER, 'main_voice_operator'), S('main_data_operator', CUSTOMER, 'main_data_operator'),
    ] },
    { id: 'reasons', survey: CUSTOMER, metrics: perOp((op) => M(`main_sim_reasons:${op}`, CUSTOMER, `main_sim_reasons:${op}`, {
      tpl: 'main_sim_reasons', operator: op, eligibleKey: 'mainOperator', eligible: (r) => mainOps(r).includes(op),
    })) },
    { id: 'satisfaction', survey: CUSTOMER, metrics: perOp((op) => S(`satisfaction:${op}`, CUSTOMER, `satisfaction:${op}`, {
      tpl: 'satisfaction', kind: 'likert', operator: op, eligibleKey: 'usesOperator', eligible: (r) => has(codesOf(r, 'used_operators'), op),
    })) },
    { id: 'africell', survey: CUSTOMER, metrics: [
      { id: 'africell_status', kind: 'single', survey: CUSTOMER, qid: 'used_operators', titleKey: 'africellStatus', eligibleKey: 'answeredKnownUsed',
        eligible: (r) => codesOf(r, 'known_operators') && codesOf(r, 'used_operators'),
        get: (r) => {
          const k = has(codesOf(r, 'known_operators'), 'AFRICELL'); const u = has(codesOf(r, 'used_operators'), 'AFRICELL');
          if (!codesOf(r, 'known_operators') || !codesOf(r, 'used_operators')) return null;
          if (u && k) return { code: 'USES', labelKey: 'africellUses' };
          if (u) return { code: 'USED_NOT_KNOWN', labelKey: 'africellUsedNotKnown' };
          return k ? { code: 'KNOWN_NOT_USED', labelKey: 'africellKnownNotUsed' } : { code: 'NOT_KNOWN', labelKey: 'africellNotKnown' };
        } },
      M('why_not_africell', CUSTOMER, 'why_not_africell', { eligibleKey: 'knownNotUsedAfricell', eligible: (r) => has(codesOf(r, 'known_operators'), 'AFRICELL') && codesOf(r, 'used_operators') && !has(codesOf(r, 'used_operators'), 'AFRICELL') }),
      M('why_started_africell', CUSTOMER, 'why_started_africell', { eligibleKey: 'usesAfricell', eligible: (r) => has(codesOf(r, 'used_operators'), 'AFRICELL') }),
    ] },
    { id: 'topup', survey: CUSTOMER, metrics: [M('topup_methods', CUSTOMER, 'topup_methods'), M('offer_channels', CUSTOMER, 'offer_channels')] },
    { id: 'spend', survey: CUSTOMER, metrics: [
      S('voice_spend', CUSTOMER, 'voice_spend'),
      S('data_spend', CUSTOMER, 'data_spend', { eligibleKey: 'usesData', eligible: (r) => { const d = codeOf(r, 'main_data_operator'); return d !== null && d !== 'NO_DATA'; } }),
    ] },
    { id: 'mobilemoney', survey: CUSTOMER, metrics: [
      { id: 'mm_adoption', kind: 'single', survey: CUSTOMER, qid: 'payment_accounts', titleKey: 'mmAdoption', eligibleKey: 'answeredAccounts',
        get: (r) => { const a = codesOf(r, 'payment_accounts'); if (!a) return null; return a.some((c) => c !== 'NONE') ? { code: 'YES', labelKey: 'yes' } : { code: 'NO', labelKey: 'no' }; } },
      M('payment_accounts', CUSTOMER, 'payment_accounts'),
      M('why_no_afrimoney', CUSTOMER, 'why_no_afrimoney', { eligibleKey: 'noAfrimoney', eligible: (r) => codesOf(r, 'payment_accounts') && !has(codesOf(r, 'payment_accounts'), 'AFRIMONEY') }),
      M('cash_difficulties', CUSTOMER, 'cash_difficulties', { eligibleKey: 'mmHolder', eligible: (r) => (codesOf(r, 'payment_accounts') ?? []).some((c) => Q20_ELIGIBLE_ACCOUNTS.includes(c)) }),
    ] },
    { id: 'ranking', survey: CUSTOMER, metrics: [
      'rank_voice_quality', 'rank_data_quality', 'rank_coverage', 'rank_cheapest_calls',
      'rank_cheapest_data', 'rank_voucher_access', 'rank_mm_agent_access', 'rank_customer_service',
    ].map((q) => S(q, CUSTOMER, q, { kind: 'rank' })) },
  ];
}

function retailThemes() {
  const perOp = (f) => OPS.flatMap(f);
  return [
    { id: 'outlets', survey: RETAIL, metrics: [
      S('seller_municipality', RETAIL, 'seller_municipality'), S('outlet_type', RETAIL, 'outlet_type'),
      M('airtime_operators', RETAIL, 'airtime_operators'), M('sim_operators', RETAIL, 'sim_operators'),
    ] },
    { id: 'sales', survey: RETAIL, metrics: perOp((op) => [
      S(`evc_band:${op}`, RETAIL, 'daily_sales', { tpl: 'daily_sales', field: 'evc_band', operator: op, eligibleKey: 'sellsAirtime', eligible: (r) => has(codesOf(r, 'airtime_operators'), op), get: (r) => cell(r, `daily_sales:${op}`, 'evc_band') }),
      S(`sc_band:${op}`, RETAIL, 'daily_sales', { tpl: 'daily_sales', field: 'sc_band', operator: op, eligibleKey: 'sellsAirtime', eligible: (r) => has(codesOf(r, 'airtime_operators'), op), get: (r) => cell(r, `daily_sales:${op}`, 'sc_band') }),
      { id: `sims_sold:${op}`, kind: 'num', survey: RETAIL, qid: 'daily_sales', tpl: 'daily_sales', field: 'sims_sold', operator: op, eligibleKey: 'sellsSims', eligible: (r) => has(codesOf(r, 'sim_operators'), op), get: (r) => cellNumber(r, `daily_sales:${op}`, 'sims_sold') },
      { id: `sim_price:${op}`, kind: 'num', survey: RETAIL, qid: 'sim_price', tpl: 'sim_price', operator: op, unit: 'Kz', eligibleKey: 'sellsSims', eligible: (r) => has(codesOf(r, 'sim_operators'), op), get: (r) => number(r, `sim_price:${op}`) },
    ]) },
    { id: 'stockouts', survey: RETAIL, metrics: OPS.map((op) => M(`stockouts:${op}`, RETAIL, `stockouts:${op}`, { tpl: 'stockouts', operator: op, eligibleKey: 'sellsOperator', eligible: (r) => saleOps(r).includes(op) })) },
    { id: 'recommend', survey: RETAIL, metrics: [
      S('recommend_vouchers', RETAIL, 'recommend_vouchers'), S('recommend_sims', RETAIL, 'recommend_sims'),
      M('recommend_reasons', RETAIL, 'recommend_reasons', { eligibleKey: 'recommends', eligible: (r) => isOp(codeOf(r, 'recommend_vouchers')) || isOp(codeOf(r, 'recommend_sims')) }),
    ] },
    { id: 'rmm', survey: RETAIL, metrics: [M('mm_services', RETAIL, 'mm_services')] },
    { id: 'branding', survey: RETAIL, metrics: [
      M('branding', RETAIL, 'branding'),
      { id: 'africell_branding', kind: 'single', survey: RETAIL, qid: 'branding', titleKey: 'africellBranding', eligibleKey: 'answeredBranding',
        get: (r) => { const b = codesOf(r, 'branding'); if (!b) return null; return b.includes('AFRICELL') ? { code: 'YES', labelKey: 'yes' } : { code: 'NO', labelKey: 'no' }; } },
    ] },
  ];
}

export const THEMES = [...customerThemes(), ...retailThemes(), { id: 'geography', survey: null, metrics: [] }];
export const CUSTOMER_THEME_IDS = customerThemes().map((t) => t.id);

/** Title parts so the UI can translate derived titles and keep questionnaire text as written. */
export function metricTitle(spec) {
  if (spec.titleKey) return { key: spec.titleKey };
  const cfg = CONFIG[spec.survey];
  const tplId = spec.tpl ?? spec.qid;
  let text = questionText(cfg, tplId, spec.operator);
  if (spec.field) { const f = cfg.questions.find((q) => q.id === tplId)?.fields?.find((x) => x.id === spec.field); text = `${OP_NAME[spec.operator] ?? ''} · ${f?.label ?? spec.field}`; }
  const n = questionNumber(cfg, tplId);
  return { text, number: n };
}

/** Computes every metric of one theme over `records` (already filtered). */
export function computeTheme(theme, records) {
  const scope = records.filter((r) => r.survey_type === theme.survey);
  return theme.metrics.map((spec) => {
    const elig = spec.eligible ? scope.filter((r) => spec.eligible(r)) : scope;
    const title = metricTitle(spec);
    const head = { id: spec.id, themeId: theme.id, kind: spec.kind, eligibleKey: spec.eligibleKey ?? 'all', operator: spec.operator, unit: spec.unit, title };
    if (spec.kind === 'num') return { ...head, ...tallyNumber(elig, spec.get) };
    if (spec.kind === 'multi') return { ...head, ...tallyMulti(elig, spec.get) };
    const t = tallySingle(elig, spec.get);
    if (spec.kind === 'likert') return { ...head, ...t, mean: likertMean(t.rows) };
    if (spec.kind === 'rank') {
      const opinion = t.rows.filter((r) => r.code !== 'DONT_KNOW');
      const opinionBase = opinion.reduce((s, r) => s + r.count, 0);
      const af = t.rows.find((r) => r.code === 'AFRICELL')?.count ?? 0;
      return { ...head, ...t, opinionBase, africellOpinionPct: opinionBase ? Math.round((af / opinionBase) * 1000) / 10 : null };
    }
    return { ...head, ...t };
  });
}

/** Interviews per municipality against the full option list. Counts only: not network coverage. */
export function computeGeography(records) {
  const out = [];
  for (const [survey, qid] of [[CUSTOMER, 'municipality'], [RETAIL, 'seller_municipality']]) {
    const opts = CONFIG[survey].questions.find((q) => q.id === qid).options;
    const scope = records.filter((r) => r.survey_type === survey);
    const counts = new Map();
    for (const r of scope) { const v = single(r, qid); if (v) { const c = counts.get(v.code) ?? { count: 0, ids: [] }; c.count += 1; c.ids.push(r.survey_id); counts.set(v.code, c); } }
    out.push({
      survey, base: scope.length, answered: [...counts.values()].reduce((s, c) => s + c.count, 0),
      rows: opts.map((o) => ({ code: o.code, label: o.label, count: counts.get(o.code)?.count ?? 0, ids: counts.get(o.code)?.ids ?? [] })),
    });
  }
  return out;
}
