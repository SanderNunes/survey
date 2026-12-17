// Luanda Market Survey — Part 2, Retail outlet survey. Source of truth:
// docs/luanda/traceability.md. Portuguese labels await Marketing approval (D13).

import { defineSurvey } from '@/surveys/engine/checkConfig';

// ── Pending business decisions (docs/luanda/README.md) ──────────────────────
/**
 * D5: scratch-card denominations per operator. PROVISIONAL (illustrative values
 * from the spec) until Marketing supplies approved, versioned lists. Shape:
 *   { UNITEL: [{ code: 'D_500', label: '500 Kz' }, ...], ... }
 */
const SC_DEFAULT = [
  { code: 'D_100', label: '100 Kz' },
  { code: 'D_200', label: '200 Kz' },
  { code: 'D_500', label: '500 Kz' },
  { code: 'D_1000', label: '1.000 Kz' },
  { code: 'D_2000', label: '2.000 Kz' },
];
// PROVISIONAL: illustrative values, not verified official denominations.
// Replace per operator once Marketing supplies the approved lists.
export const SC_DENOMINATIONS = {
  UNITEL: SC_DEFAULT,
  AFRICELL: SC_DEFAULT,
  MOVICEL: SC_DEFAULT,
};
/** D7: whether the enumerator may record a GPS exception instead of a fix. */
export const GPS_EXCEPTIONS_ALLOWED = false;
/** D7 pilot defaults: <= acceptM accept, <= warnUntilM accept with warning, above: recapture. */
export const GPS_THRESHOLDS = { acceptM: 25, warnUntilM: 50 };

const o = (code, label) => ({ code, label });
const OTHER = o('OTHER', 'Outro (especificar)');

export const OPERATOR_CODES = ['UNITEL', 'AFRICELL', 'MOVICEL'];
export const OPERATOR_LABELS = { UNITEL: 'Unitel', AFRICELL: 'Africell', MOVICEL: 'Movicel' };
const OPERATORS = OPERATOR_CODES.map((c) => o(c, OPERATOR_LABELS[c]));
const NONE_OP = o('NONE', 'Nenhuma');

const SALES_BANDS = [
  o('NOT_SOLD', 'Não vende'),
  o('LT_5000', 'Menos de 5.000 Kz'),
  o('B_5000_9999', '5.000–9.999 Kz'),
  o('B_10000_24999', '10.000–24.999 Kz'),
  o('B_25000_49999', '25.000–49.999 Kz'),
  o('B_50000_99999', '50.000–99.999 Kz'),
  o('GTE_100000', '100.000 Kz ou mais'),
];

const MUNICIPALITIES = [
  o('LUANDA', 'Luanda'), o('BELAS', 'Belas'), o('CACUACO', 'Cacuaco'), o('CAZENGA', 'Cazenga'),
  o('KILAMBA_KIAXI', 'Kilamba Kiaxi'), o('TALATONA', 'Talatona'), o('VIANA', 'Viana'), OTHER,
];

const ops = (ctx, id) => ctx.arr(id).filter((c) => OPERATOR_CODES.includes(c));

const questions = [
  // ── A — Recargas e cartões SIM ───────────────────────────────────────────
  {
    id: 'airtime_operators', number: 1, section: 'A', type: 'MC', exclusive: ['NONE'],
    label: 'Recargas de que operadoras vende?', options: [...OPERATORS, o('NONE', 'Nenhuma')],
  },
  {
    id: 'sim_operators', number: 2, section: 'A', type: 'MC', exclusive: ['NONE'],
    label: 'Cartões SIM de que operadoras vende?', options: [...OPERATORS, o('NONE', 'Nenhuma')],
  },
  {
    id: 'sale_operators', type: 'DERIVED', dependsOn: ['airtime_operators', 'sim_operators'],
    // union of Q1 and Q2, never including the NONE sentinel
    derive: (ctx) => OPERATOR_CODES.filter(
      (c) => ops(ctx, 'airtime_operators').includes(c) || ops(ctx, 'sim_operators').includes(c),
    ),
  },
  {
    id: 'sim_operators_sold', type: 'DERIVED', dependsOn: ['sim_operators'],
    derive: (ctx) => ops(ctx, 'sim_operators'),
  },
  {
    id: 'daily_sales', number: 3, section: 'A', type: 'GRID',
    label: 'Quais são as vendas diárias de {operator}?',
    repeatFor: { source: 'sale_operators', order: OPERATOR_CODES },
    dependsOn: ['airtime_operators', 'sim_operators'],
    fields: [
      {
        id: 'evc_band', type: 'SC', label: 'Recargas electrónicas (EVC)', options: SALES_BANDS,
        showIf: (ctx, key) => ctx.arr('airtime_operators').includes(key),
      },
      {
        id: 'sc_band', type: 'SC', label: 'Cartões de raspar (SC)', options: SALES_BANDS,
        showIf: (ctx, key) => ctx.arr('airtime_operators').includes(key),
      },
      {
        id: 'sims_sold', type: 'NUM', label: 'Cartões SIM vendidos por dia', min: 0, max: 9999, integer: true,
        showIf: (ctx, key) => ctx.arr('sim_operators').includes(key),
      },
    ],
  },
  {
    id: 'sim_price', number: 4, section: 'A', type: 'NUM', min: 0, max: 100000, integer: true, unit: 'Kz',
    inputMode: 'numeric',
    label: 'Qual é o preço de venda do SIM {operator}? (Kz, 0 se grátis)',
    repeatFor: { source: 'sim_operators_sold', order: OPERATOR_CODES },
  },
  {
    id: 'sc_operators', type: 'DERIVED', dependsOn: ['airtime_operators', 'daily_sales'],
    // operators whose scratch cards the outlet actually sells
    derive: (ctx) => ops(ctx, 'airtime_operators').filter((c) => {
      const band = ctx.get('daily_sales', c)?.sc_band;
      return band !== undefined && band !== 'NOT_SOLD';
    }),
  },
  {
    id: 'sc_stock', number: 5, section: 'A', type: 'MC', exclusive: ['NONE_IN_STOCK'],
    label: 'Que denominações de cartões de raspar da {operator} tem em stock agora?',
    repeatFor: { source: 'sc_operators', order: OPERATOR_CODES },
    // Only official denominations (D5) plus the original "Sem stock" option.
    optionsFn: (ctx, key) => [...(SC_DENOMINATIONS[key] || []), o('NONE_IN_STOCK', 'Sem stock')],
  },
  {
    id: 'stockouts', number: 6, section: 'A', type: 'MC', exclusive: ['NO'],
    label: 'Nos últimos 7 dias, ficou sem algum destes da {operator}?',
    repeatFor: { source: 'sale_operators', order: OPERATOR_CODES },
    options: [o('NO', 'Não'), o('EVC', 'EVC'), o('SC', 'SC'), o('SIMS', 'SIMs')],
  },

  // ── B — Recomendação ─────────────────────────────────────────────────────
  {
    id: 'recommend_vouchers', number: 7, section: 'B', type: 'SC',
    label: 'Que operadora recomenda aos clientes para vouchers?',
    options: [...OPERATORS, o('NONE', 'Não recomendo')],
  },
  {
    id: 'recommend_sims', number: 8, section: 'B', type: 'SC',
    label: 'Que operadora recomenda aos clientes para SIMs?',
    options: [...OPERATORS, o('NONE', 'Não recomendo')],
  },
  {
    id: 'recommend_reasons', number: 9, section: 'B', type: 'MC', other: true,
    label: 'Porque as recomenda?',
    dependsOn: ['recommend_vouchers', 'recommend_sims'],
    showIf: (ctx) => ['recommend_vouchers', 'recommend_sims'].some(
      (id) => ctx.has(id) && ctx.get(id) !== 'NONE',
    ),
    options: [
      o('NETWORK_QUALITY', 'Qualidade da rede'), o('WIDER_COVERAGE', 'Maior cobertura'),
      o('INTERNET_SPEED', 'Velocidade da internet'), o('CHEAPER_DATA', 'Dados mais baratos'),
      o('CHEAPER_CALLS', 'Chamadas mais baratas'), o('BETTER_MARGIN', 'Melhor comissão ou margem'),
      o('ALWAYS_IN_STOCK', 'Sempre em stock'),
      o('BRAND_AMBASSADOR', 'Embaixador da marca da operadora'), OTHER,
    ],
  },

  // ── C — Dinheiro móvel e dados do ponto de venda ─────────────────────────
  {
    id: 'mm_services', number: 10, section: 'C', type: 'MC', exclusive: ['NONE'],
    label: 'Que serviços de dinheiro móvel oferece?',
    options: [o('AFRIMONEY', 'Afrimoney'), o('UNITEL_MONEY', 'Unitel Money'), o('E_KWANZA', 'e-Kwanza'), o('NONE', 'Nenhum')],
  },
  {
    id: 'seller_phone', number: 11, section: 'C', type: 'TXT', pattern: /^9\d{8}$/,
    inputMode: 'tel', placeholder: '9XXXXXXXX', maxLength: 9,
    label: 'Número de telefone do vendedor (9XXXXXXXX)',
  },
  {
    id: 'seller_municipality', number: 11, section: 'C', type: 'SC', other: true,
    label: 'Município do vendedor', options: MUNICIPALITIES,
  },
  {
    id: 'seller_neighbourhood', number: 11, section: 'C', type: 'TXT', minLength: 2, maxLength: 80,
    label: 'Bairro do vendedor',
  },
  { id: 'gps', number: 12, section: 'C', type: 'GPS', label: 'Localização GPS' },
  {
    id: 'outlet_type', number: 13, section: 'C', type: 'SC', other: true, label: 'Tipo de ponto de venda',
    options: [
      o('SHOP', 'Loja'), o('CANTINA', 'Cantina'), o('KIOSK', 'Quiosque'), o('BANCA', 'Banca'),
      o('ROULOTTE', 'Roulotte'), o('STREET_VENDOR', 'Vendedora ambulante (zungueira)'), OTHER,
    ],
  },
  {
    id: 'branding', number: 14, section: 'C', type: 'MC', exclusive: ['NONE'],
    label: 'Marca visível no ponto de venda (observado)',
    options: [...OPERATORS, NONE_OP],
  },
  { id: 'branding_photo', number: 14, section: 'C', type: 'PHOTO', label: 'Fotografia do ponto de venda' },
];

// Soft warnings only (D14): they never block completion.
const softChecks = [
  {
    id: 'stockout_without_product',
    dependsOn: ['airtime_operators', 'sim_operators', 'stockouts'],
    check: (ctx) => {
      for (const code of OPERATOR_CODES) {
        const picks = ctx.arr('stockouts', code);
        const sellsAirtime = ctx.arr('airtime_operators').includes(code);
        const sellsSims = ctx.arr('sim_operators').includes(code);
        if (
          (!sellsAirtime && (picks.includes('EVC') || picks.includes('SC'))) ||
          (!sellsSims && picks.includes('SIMS'))
        ) {
          return `Falta de stock indicada para um produto que a ${OPERATOR_LABELS[code]} não vende neste ponto. Confirme.`;
        }
      }
      return null;
    },
  },
];

export const retailSurveyConfig = defineSurvey({
  type: 'luanda_retail',
  version: 1,
  schemaVersion: 1,
  title: 'Inquérito a Pontos de Venda',
  operatorLabels: OPERATOR_LABELS,
  gpsExceptionsAllowed: GPS_EXCEPTIONS_ALLOWED,
  // D7 pilot defaults, to become per-campaign configuration.
  gpsThresholds: GPS_THRESHOLDS,
  sections: [
    { id: 'A', title: 'A – Recargas e cartões SIM' },
    { id: 'B', title: 'B – Recomendação' },
    { id: 'C', title: 'C – Dinheiro móvel e dados do ponto de venda' },
  ],
  questions,
  softChecks,
});
