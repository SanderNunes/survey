// Shared helpers for engine tests (not imported by production code).
import { resolveQuestions } from './engine/resolveQuestions.js';

export const resolveWith = (config, answers = {}, other = {}, bindings = {}) =>
  resolveQuestions(config, { answers, other, bindings });

export const idsOf = (resolved) => resolved.questions.map((q) => q.id);

export const CUSTOMER_HAPPY = {
  municipality: 'LUANDA',
  neighbourhood: 'Cazenga',
  sex: 'M',
  age_range: 'A25_34',
  phone_type: ['SMARTPHONE'],
  known_operators: ['UNITEL', 'AFRICELL'],
  used_operators: ['UNITEL', 'AFRICELL'],
  main_voice_operator: 'UNITEL',
  main_data_operator: 'AFRICELL',
  'main_sim_reasons:UNITEL': ['CHEAP_CALLS'],
  'main_sim_reasons:AFRICELL': ['CHEAP_DATA'],
  voice_spend: 'B_1000_2999',
  data_spend: 'B_3000_4999',
  'satisfaction:UNITEL': 4,
  'satisfaction:AFRICELL': 5,
  why_started_africell: ['CHEAP_DATA'],
  topup_methods: ['EVC'],
  offer_channels: ['TV'],
  payment_accounts: ['AFRIMONEY'],
  cash_difficulties: ['NONE'],
  rank_voice_quality: 'UNITEL',
  rank_data_quality: 'AFRICELL',
  rank_coverage: 'UNITEL',
  rank_cheapest_calls: 'MOVICEL',
  rank_cheapest_data: 'AFRICELL',
  rank_voucher_access: 'UNITEL',
  rank_mm_agent_access: 'DONT_KNOW',
  rank_customer_service: 'UNITEL',
};

export const PHOTO_VALUE = {
  attachment_id: 'att-1', mime_type: 'image/jpeg', size_bytes: 250000, sha256: 'a'.repeat(64),
};

export const RETAIL_HAPPY = {
  airtime_operators: ['UNITEL', 'AFRICELL'],
  sim_operators: ['AFRICELL'],
  'daily_sales:UNITEL': { evc_band: 'B_5000_9999', sc_band: 'NOT_SOLD' },
  'daily_sales:AFRICELL': { evc_band: 'LT_5000', sc_band: 'LT_5000', sims_sold: 3 },
  'sim_price:AFRICELL': 0,
  'sc_stock:AFRICELL': ['NONE_IN_STOCK'],
  'stockouts:UNITEL': ['NO'],
  'stockouts:AFRICELL': ['SIMS'],
  recommend_vouchers: 'UNITEL',
  recommend_sims: 'AFRICELL',
  recommend_reasons: ['NETWORK_QUALITY'],
  mm_services: ['AFRIMONEY'],
  seller_phone: '923456789',
  seller_municipality: 'VIANA',
  seller_neighbourhood: 'Zango',
  gps: {
    status: 'captured', latitude: -8.84, longitude: 13.29, accuracy_m: 12,
    captured_at: '2026-12-15T10:00:00Z',
  },
  outlet_type: 'KIOSK',
  branding: ['AFRICELL'],
  branding_photo: PHOTO_VALUE,
};
