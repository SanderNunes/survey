import { describe, expect, it } from 'vitest';
import { retailSurveyConfig as cfg } from '@/config/luandaRetailSurvey';
import { PHOTO_VALUE, RETAIL_HAPPY, idsOf, resolveWith } from '../testHelpers.js';

describe('retail survey', () => {
  it('T01: defines the 14 source question numbers with expected ids', () => {
    const asked = cfg.questions.filter((x) => x.type !== 'DERIVED');
    expect([...new Set(asked.map((x) => x.number))]).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    expect(asked.map((x) => x.id)).toEqual([
      'airtime_operators', 'sim_operators', 'daily_sales', 'sim_price', 'sc_stock', 'stockouts',
      'recommend_vouchers', 'recommend_sims', 'recommend_reasons', 'mm_services',
      'seller_phone', 'seller_municipality', 'seller_neighbourhood', 'gps',
      'outlet_type', 'branding', 'branding_photo',
    ]);
    expect(cfg.byId.outlet_type.options).toHaveLength(7);
  });

  it('happy path completes', () => {
    const r = resolveWith(cfg, RETAIL_HAPPY);
    expect(r.errors).toEqual([]);
    expect(r.complete).toBe(true);
    expect(r.warnings).toEqual([]);
  });

  it('T12: grid rows are the union of Q1 and Q2 and exclude NONE', () => {
    const r = resolveWith(cfg, { airtime_operators: ['UNITEL'], sim_operators: ['MOVICEL'] });
    expect(idsOf(r).filter((i) => i.startsWith('daily_sales'))).toEqual(['daily_sales:UNITEL', 'daily_sales:MOVICEL']);
    const none = resolveWith(cfg, { airtime_operators: ['NONE'], sim_operators: ['NONE'] });
    expect(idsOf(none).filter((i) => i.startsWith('daily_sales'))).toEqual([]);
  });

  it('T09: airtime only has no SIM count, price or SIM stockout rows beyond its operator', () => {
    const r = resolveWith(cfg, { airtime_operators: ['UNITEL'], sim_operators: ['NONE'] });
    const grid = r.questions.find((q) => q.id === 'daily_sales:UNITEL');
    expect(grid.fields.map((f) => f.id)).toEqual(['evc_band', 'sc_band']);
    expect(idsOf(r).some((i) => i.startsWith('sim_price'))).toBe(false);
  });

  it('T10: SIMs only has only a SIM count and no scratch-card stock', () => {
    const r = resolveWith(cfg, { airtime_operators: ['NONE'], sim_operators: ['AFRICELL'] });
    const grid = r.questions.find((q) => q.id === 'daily_sales:AFRICELL');
    expect(grid.fields.map((f) => f.id)).toEqual(['sims_sold']);
    expect(idsOf(r)).toContain('sim_price:AFRICELL');
    expect(idsOf(r).some((i) => i.startsWith('sc_stock'))).toBe(false);
  });

  it('T11: selling neither hides Q3-Q6 and the survey can still complete', () => {
    const base = { ...RETAIL_HAPPY, airtime_operators: ['NONE'], sim_operators: ['NONE'] };
    for (const k of Object.keys(base)) if (/^(daily_sales|sim_price|sc_stock|stockouts):/.test(k)) delete base[k];
    const r = resolveWith(cfg, base);
    expect(idsOf(r).some((i) => /^(daily_sales|sim_price|sc_stock|stockouts)/.test(i))).toBe(false);
    expect(r.complete).toBe(true);
  });

  it('T07: Nenhum / Não are exclusive', () => {
    const r = resolveWith(cfg, { airtime_operators: ['UNITEL', 'NONE'], sim_operators: ['NONE', 'UNITEL'] });
    expect(r.state.answers.airtime_operators).toEqual(['NONE']);
    expect(r.state.answers.sim_operators).toEqual(['UNITEL']);
    const so = resolveWith(cfg, { airtime_operators: ['UNITEL'], 'stockouts:UNITEL': ['EVC', 'NO'] });
    expect(so.state.answers['stockouts:UNITEL']).toEqual(['NO']);
  });

  it('T43 / D5: stock options are the provisional denominations plus exclusive "Sem stock"', () => {
    const r = resolveWith(cfg, {
      airtime_operators: ['UNITEL'],
      'daily_sales:UNITEL': { evc_band: 'LT_5000', sc_band: 'LT_5000' },
    });
    const q = r.questions.find((x) => x.id === 'sc_stock:UNITEL');
    expect(q.options.map((o) => o.code)).toEqual(['D_100', 'D_200', 'D_500', 'D_1000', 'D_2000', 'NONE_IN_STOCK']);
    expect(q.options.at(-1).label).toBe('Sem stock');
    expect(q.exclusive).toEqual(['NONE_IN_STOCK']);
  });

  it('Q5 is not asked for operators whose scratch cards are "Não vende"', () => {
    const r = resolveWith(cfg, RETAIL_HAPPY);
    expect(idsOf(r)).not.toContain('sc_stock:UNITEL');
    expect(idsOf(r)).toContain('sc_stock:AFRICELL');
  });

  it('removing an operator from Q1/Q2 drops its grid, price, stock and stockout answers', () => {
    const r = resolveWith(cfg, { ...RETAIL_HAPPY, airtime_operators: ['UNITEL'], sim_operators: ['NONE'] });
    for (const k of ['daily_sales:AFRICELL', 'sim_price:AFRICELL', 'sc_stock:AFRICELL', 'stockouts:AFRICELL']) {
      expect(r.state.answers[k]).toBeUndefined();
    }
  });

  it('D8: sims_sold 0 is a valid answer distinct from missing', () => {
    const zero = resolveWith(cfg, { sim_operators: ['AFRICELL'], 'daily_sales:AFRICELL': { sims_sold: 0 } });
    expect(zero.errors.find((e) => e.id === 'daily_sales:AFRICELL.sims_sold')).toBeUndefined();
    const missing = resolveWith(cfg, { sim_operators: ['AFRICELL'] });
    expect(missing.errors.find((e) => e.id === 'daily_sales:AFRICELL')).toBeTruthy();
    const empty = resolveWith(cfg, { sim_operators: ['AFRICELL'], 'daily_sales:AFRICELL': {} });
    expect(empty.errors.find((e) => e.id === 'daily_sales:AFRICELL')).toBeTruthy();
  });

  it('validates SIM price, phone and counts', () => {
    const r = resolveWith(cfg, {
      sim_operators: ['AFRICELL'], 'sim_price:AFRICELL': -5, seller_phone: '12345',
      'daily_sales:AFRICELL': { sims_sold: 1.5 },
    });
    const codes = (id) => r.errors.filter((e) => e.id === id).map((e) => e.code);
    expect(codes('sim_price:AFRICELL')).toEqual(['out_of_range']);
    expect(codes('seller_phone')).toEqual(['invalid_pattern']);
    expect(codes('daily_sales:AFRICELL.sims_sold')).toEqual(['not_integer']);
  });

  it('Q9 only when a recommendation other than "Não recomendo" exists', () => {
    const none = resolveWith(cfg, { recommend_vouchers: 'NONE', recommend_sims: 'NONE' });
    expect(idsOf(none)).not.toContain('recommend_reasons');
    const one = resolveWith(cfg, { recommend_vouchers: 'NONE', recommend_sims: 'AFRICELL' });
    expect(idsOf(one)).toContain('recommend_reasons');
  });

  it('GPS: captured needs a full fix; exceptions rejected while D7 is pending', () => {
    const bad = resolveWith(cfg, { gps: { status: 'captured', latitude: 200 } });
    expect(bad.errors.find((e) => e.id === 'gps')?.code).toBe('gps_invalid');
    const exc = resolveWith(cfg, { gps: { status: 'exception', exception_reason: 'sem sinal' } });
    expect(exc.errors.find((e) => e.id === 'gps')?.code).toBe('gps_exception_not_allowed');
  });

  it('branding photo is required even when the outlet is unbranded', () => {
    const r = resolveWith(cfg, { branding: ['NONE'] });
    expect(r.errors.find((e) => e.id === 'branding_photo')?.code).toBe('required');
    const ok = resolveWith(cfg, { branding: ['NONE'], branding_photo: PHOTO_VALUE });
    expect(ok.errors.find((e) => e.id === 'branding_photo')).toBeUndefined();
  });

  it('stockout for a product not sold is a soft warning only', () => {
    const r = resolveWith(cfg, {
      airtime_operators: ['NONE'], sim_operators: ['UNITEL'], 'stockouts:UNITEL': ['EVC'],
    });
    expect(r.warnings.map((w) => w.id)).toContain('stockout_without_product');
    expect(r.state.answers['stockouts:UNITEL']).toEqual(['EVC']); // original option kept
  });
});
