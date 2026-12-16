// Luanda Market Survey — Part 1, Customer survey. Source of truth:
// docs/luanda/traceability.md (derived from the approved Word questionnaire).
// Portuguese labels are proposed translations awaiting Marketing approval (D13).

import { defineSurvey } from '@/surveys/engine/checkConfig';

// ── Pending business decisions (docs/luanda/README.md) ──────────────────────
/** D2: when true, single-operator respondents are first asked whether they use mobile data. */
export const CLARIFY_DATA_USE = false;
/** D3: Q18 accounts that make a respondent eligible for Q20. */
export const Q20_ELIGIBLE_ACCOUNTS = ['AFRIMONEY', 'UNITEL_MONEY', 'E_KWANZA', 'MULTICAIXA_EXPRESS'];

const o = (code, label) => ({ code, label });
const OTHER = o('OTHER', 'Outro (especificar)');

export const OPERATOR_CODES = ['UNITEL', 'AFRICELL', 'MOVICEL'];
export const OPERATOR_LABELS = { UNITEL: 'Unitel', AFRICELL: 'Africell', MOVICEL: 'Movicel' };
const OPERATORS = OPERATOR_CODES.map((c) => o(c, OPERATOR_LABELS[c]));
const NO_DATA = o('NO_DATA', 'Não utilizo dados móveis');

const SPEND_BANDS = [
  o('LT_1000', 'Menos de 1.000 Kz'),
  o('B_1000_2999', '1.000–2.999 Kz'),
  o('B_3000_4999', '3.000–4.999 Kz'),
  o('B_5000_9999', '5.000–9.999 Kz'),
  o('B_10000_19999', '10.000–19.999 Kz'),
  o('GTE_20000', '20.000 Kz ou mais'),
  o('DONT_KNOW', 'Não sei'),
];

const SATISFACTION = [
  { code: 1, label: '1 Muito insatisfeito' },
  { code: 2, label: '2 Insatisfeito' },
  { code: 3, label: '3 Neutro' },
  { code: 4, label: '4 Satisfeito' },
  { code: 5, label: '5 Muito satisfeito' },
];

const operatorsIn = (ctx, id) => ctx.arr(id).filter((c) => OPERATOR_CODES.includes(c));
const rank = (id, label, number) => ({
  id, number, section: 'E', type: 'SC', label,
  options: [...OPERATORS, o('DONT_KNOW', 'Não sei')],
});

const questions = [
  // ── A — Localização e perfil ─────────────────────────────────────────────
  {
    id: 'municipality', number: 1, section: 'A', type: 'SC', other: true, label: 'Município',
    options: [
      o('LUANDA', 'Luanda'), o('BELAS', 'Belas'), o('CACUACO', 'Cacuaco'), o('CAZENGA', 'Cazenga'),
      o('KILAMBA_KIAXI', 'Kilamba Kiaxi'), o('TALATONA', 'Talatona'), o('VIANA', 'Viana'), OTHER,
    ],
  },
  { id: 'neighbourhood', number: 2, section: 'A', type: 'TXT', label: 'Bairro', minLength: 2, maxLength: 80 },
  { id: 'sex', number: 3, section: 'A', type: 'SC', label: 'Sexo', options: [o('M', 'Masculino'), o('F', 'Feminino')] },
  {
    id: 'age_range', number: 4, section: 'A', type: 'SC', label: 'Faixa etária',
    options: [
      o('A16_24', '16–24'), o('A25_34', '25–34'), o('A35_44', '35–44'),
      o('A45_54', '45–54'), o('A55_PLUS', '55 ou mais'),
    ],
  },
  {
    id: 'phone_type', number: 5, section: 'A', type: 'MC', label: 'Que tipo de telemóvel tem?',
    options: [o('SMARTPHONE', 'Smartphone'), o('BUTTON', 'Telemóvel de botões')],
  },

  // ── B — Operadoras móveis ────────────────────────────────────────────────
  {
    id: 'known_operators', number: 6, section: 'B', type: 'MC',
    label: 'Que operadoras móveis conhece?', options: OPERATORS,
  },
  {
    id: 'used_operators', number: 7, section: 'B', type: 'MC',
    label: 'Que operadoras móveis utiliza?', options: OPERATORS,
  },
  {
    id: 'main_voice_operator', number: 8, section: 'B', type: 'SC',
    label: 'Qual é a operadora do seu SIM principal para chamadas?',
    dependsOn: ['used_operators'],
    showIf: (ctx) => operatorsIn(ctx, 'used_operators').length >= 2,
    autofill: (ctx) => {
      const used = operatorsIn(ctx, 'used_operators');
      return used.length === 1 ? used[0] : undefined;
    },
    optionsFn: (ctx) => OPERATORS.filter((op) => ctx.arr('used_operators').includes(op.code)),
  },
  ...(CLARIFY_DATA_USE
    ? [{
        id: 'uses_mobile_data', number: 9, section: 'B', type: 'SC',
        label: 'Utiliza dados móveis?', dependsOn: ['used_operators'],
        showIf: (ctx) => operatorsIn(ctx, 'used_operators').length === 1,
        options: [o('YES', 'Sim'), o('NO', 'Não')],
      }]
    : []),
  {
    id: 'main_data_operator', number: 9, section: 'B', type: 'SC',
    label: 'Qual é a operadora do seu SIM principal para dados?',
    dependsOn: CLARIFY_DATA_USE ? ['used_operators', 'uses_mobile_data'] : ['used_operators'],
    showIf: (ctx) => {
      const n = operatorsIn(ctx, 'used_operators').length;
      return CLARIFY_DATA_USE ? n >= 2 : n >= 1;
    },
    autofill: CLARIFY_DATA_USE
      ? (ctx) => {
          const used = operatorsIn(ctx, 'used_operators');
          if (used.length !== 1) return undefined;
          const answer = ctx.get('uses_mobile_data');
          if (answer === 'YES') return used[0];
          if (answer === 'NO') return 'NO_DATA';
          return undefined;
        }
      : undefined,
    optionsFn: (ctx) => [
      ...OPERATORS.filter((op) => ctx.arr('used_operators').includes(op.code)),
      NO_DATA,
    ],
  },
  {
    id: 'main_operators', type: 'DERIVED',
    dependsOn: ['main_voice_operator', 'main_data_operator'],
    // Distinct main-SIM operators (dedupes voice/data; NO_DATA is not an operator).
    derive: (ctx) => [
      ...new Set(
        [ctx.get('main_voice_operator'), ctx.get('main_data_operator')]
          .filter((c) => OPERATOR_CODES.includes(c)),
      ),
    ],
  },
  {
    id: 'main_sim_reasons', number: 10, section: 'B', type: 'MC', other: true,
    label: 'Porque é que a {operator} é o seu SIM principal?',
    repeatFor: { source: 'main_operators', order: OPERATOR_CODES },
    options: [
      o('CHEAP_CALLS', 'Chamadas mais baratas'), o('CHEAP_DATA', 'Dados mais baratos'),
      o('NETWORK_QUALITY', 'Qualidade da rede'), o('FAST_INTERNET', 'Internet mais rápida'),
      o('WIDE_COVERAGE', 'Ampla cobertura'), o('ONLY_NETWORK', 'Única rede na minha zona'),
      o('MANY_DATA_PACKAGES', 'Muitos pacotes de dados'), o('MANY_PROMOS', 'Muitas promoções'),
      o('BRAND_IMAGE', 'Imagem da marca'), o('FRIENDS_FAMILY', 'Amigos e família usam'), OTHER,
    ],
  },
  {
    id: 'voice_spend', number: 11, section: 'B', type: 'SC',
    label: 'Quanto gasta por mês em chamadas no seu SIM principal?',
    boundTo: 'main_voice_operator', dependsOn: ['main_voice_operator'],
    showIf: (ctx) => ctx.has('main_voice_operator'),
    options: SPEND_BANDS,
  },
  {
    id: 'data_spend', number: 12, section: 'B', type: 'SC',
    label: 'Quanto gasta por mês em dados no seu SIM principal de dados?',
    boundTo: 'main_data_operator', dependsOn: ['main_data_operator'],
    showIf: (ctx) => ctx.has('main_data_operator') && ctx.get('main_data_operator') !== 'NO_DATA',
    options: SPEND_BANDS,
  },
  {
    id: 'satisfaction', number: 13, section: 'B', type: 'LIK',
    label: 'Quão satisfeito está com o seu SIM {operator}?',
    repeatFor: { source: 'used_operators', order: OPERATOR_CODES },
    options: SATISFACTION,
  },
  {
    id: 'why_not_africell', number: 14, section: 'B', type: 'MC', other: true,
    label: 'Porque não utiliza a Africell?',
    dependsOn: ['known_operators', 'used_operators'],
    showIf: (ctx) => ctx.arr('known_operators').includes('AFRICELL') && !ctx.arr('used_operators').includes('AFRICELL'),
    options: [
      o('POOR_COVERAGE', 'Fraca cobertura onde vivo ou trabalho'), o('POOR_NETWORK', 'Fraca qualidade da rede'),
      o('SLOW_INTERNET', 'Internet lenta'), o('EXPENSIVE_CALLS', 'Chamadas caras'),
      o('EXPENSIVE_DATA', 'Dados caros'), o('FRIENDS_OTHER_NET', 'Amigos e família usam outra rede'),
      o('HARD_VOUCHERS', 'Difícil encontrar vouchers'), o('HARD_SIM', 'Difícil encontrar um SIM'),
      o('KEEP_NUMBER', 'Não quero mudar de número'), o('POOR_SERVICE', 'Mau atendimento ao cliente'),
      o('NEVER_THOUGHT', 'Nunca pensei nisso'), OTHER,
    ],
  },
  {
    id: 'why_started_africell', number: 15, section: 'B', type: 'MC', other: true,
    label: 'Porque começou a utilizar a Africell?',
    dependsOn: ['used_operators'],
    showIf: (ctx) => ctx.arr('used_operators').includes('AFRICELL'),
    options: [
      o('CHEAP_CALLS', 'Chamadas mais baratas'), o('NETWORK_QUALITY', 'Qualidade da rede'),
      o('CHEAP_DATA', 'Dados mais baratos'), o('FAST_INTERNET', 'Internet mais rápida'),
      o('WIDE_COVERAGE', 'Ampla cobertura'), o('BRAND_IMAGE', 'Imagem da marca'),
      o('FRIENDS_FAMILY', 'Amigos e família'), o('MANY_PROMOS', 'Muitas promoções'),
      o('FREE_SIM', 'SIM grátis'), o('PROMOTER_RECOMMENDED', 'Recomendado por promotor ou agente de rua'), OTHER,
    ],
  },

  // ── C — Recargas e ofertas ───────────────────────────────────────────────
  {
    id: 'topup_methods', number: 16, section: 'C', type: 'MC', other: true,
    label: 'Como compra os seus vouchers / recargas?',
    options: [
      o('EVC', 'Recarga electrónica (EVC)'),
      o('EMIS', 'EMIS (ATM Multicaixa, Multicaixa Express ou app do banco)'),
      o('USSD', 'USSD'), o('DEALER', 'Revendedor'), o('SCRATCH_CARD', 'Cartão de raspar físico'), OTHER,
    ],
  },
  {
    id: 'offer_channels', number: 17, section: 'C', type: 'MC', other: true,
    label: 'Como toma conhecimento de ofertas, promoções e novos produtos?',
    options: [
      o('TV', 'TV'), o('RADIO', 'Rádio'), o('FACEBOOK', 'Facebook'), o('WHATSAPP', 'WhatsApp'),
      o('INSTAGRAM', 'Instagram'), o('TIKTOK', 'TikTok'), o('BILLBOARDS', 'Painéis publicitários'),
      o('PROMOTERS', 'Promotores'), o('STREET_AGENTS', 'Agentes de rua'),
      o('OPERATOR_SMS', 'SMS da operadora'), o('SHOP_KIOSK', 'Loja ou quiosque'),
      o('FRIENDS_FAMILY', 'Amigos e família'), OTHER,
    ],
  },

  // ── D — Dinheiro móvel ───────────────────────────────────────────────────
  {
    id: 'payment_accounts', number: 18, section: 'D', type: 'MC', exclusive: ['NONE'],
    label: 'Que contas de dinheiro móvel ou pagamento tem?',
    options: [
      o('AFRIMONEY', 'Afrimoney'), o('UNITEL_MONEY', 'Unitel Money'), o('E_KWANZA', 'e-Kwanza'),
      o('MULTICAIXA_EXPRESS', 'Multicaixa Express'), o('NONE', 'Nenhuma'),
    ],
  },
  {
    id: 'why_no_afrimoney', number: 19, section: 'D', type: 'MC', other: true,
    label: 'Porque não tem uma conta Afrimoney?',
    dependsOn: ['payment_accounts'],
    showIf: (ctx) => ctx.has('payment_accounts') && !ctx.arr('payment_accounts').includes('AFRIMONEY'),
    options: [
      o('FEW_AGENTS', 'Poucos ou nenhuns pontos de agente'), o('NO_MM', 'Não uso dinheiro móvel'),
      o('PREFER_OTHER', 'Prefiro outro serviço'), o('NOT_RELIABLE', 'Não é fiável'),
      o('PREFER_CASH', 'Prefiro dinheiro vivo'), o('CHARGES', 'Não quero pagar taxas'),
      o('DONT_KNOW_HOW', 'Não sei como abrir'), OTHER,
    ],
  },
  {
    id: 'cash_difficulties', number: 20, section: 'D', type: 'MC', other: true, exclusive: ['NONE'],
    label: 'Tem dificuldades com depósito ou levantamento? Quais?',
    dependsOn: ['payment_accounts'],
    showIf: (ctx) => ctx.arr('payment_accounts').some((a) => Q20_ELIGIBLE_ACCOUNTS.includes(a)),
    options: [
      o('NONE', 'Sem dificuldades'), o('FEW_AGENTS', 'Poucos ou nenhuns pontos de agente'),
      o('DELAYS', 'Atrasos'), o('NO_EFLOAT', 'O agente não tem e-float (depósito)'),
      o('NO_CASH', 'O agente não tem dinheiro (levantamento)'), OTHER,
    ],
  },

  // ── E — Ranking das operadoras ───────────────────────────────────────────
  rank('rank_voice_quality', 'Qual é a melhor operadora em qualidade de voz?', 21),
  rank('rank_data_quality', 'Qual é a melhor operadora em qualidade de dados?', 22),
  rank('rank_coverage', 'Qual é a melhor operadora em cobertura?', 23),
  rank('rank_cheapest_calls', 'Qual é a melhor operadora em chamadas mais baratas?', 24),
  rank('rank_cheapest_data', 'Qual é a melhor operadora em dados mais baratos?', 25),
  rank('rank_voucher_access', 'Qual é a melhor operadora em facilidade de acesso a vouchers?', 26),
  rank('rank_mm_agent_access', 'Qual é a melhor operadora em facilidade de acesso a agentes de dinheiro móvel?', 27),
  rank('rank_customer_service', 'Qual é a melhor operadora em atendimento ao cliente?', 28),
];

// Soft warnings only (D14): they never block completion.
const softChecks = [
  {
    id: 'used_not_known',
    dependsOn: ['known_operators', 'used_operators'],
    check: (ctx) => {
      const known = ctx.arr('known_operators');
      const missing = ctx.arr('used_operators').filter((c) => !known.includes(c));
      return missing.length
        ? 'As operadoras utilizadas devem estar entre as conhecidas. Confirme com o inquirido.'
        : null;
    },
  },
];

export const customerSurveyConfig = defineSurvey({
  type: 'luanda_customer',
  version: 1,
  schemaVersion: 1,
  title: 'Inquérito a Clientes',
  operatorLabels: OPERATOR_LABELS,
  sections: [
    { id: 'A', title: 'A – Localização e perfil' },
    { id: 'B', title: 'B – Operadoras móveis' },
    { id: 'C', title: 'C – Recargas e ofertas' },
    { id: 'D', title: 'D – Dinheiro móvel' },
    { id: 'E', title: 'E – Ranking das operadoras' },
  ],
  questions,
  softChecks,
});
