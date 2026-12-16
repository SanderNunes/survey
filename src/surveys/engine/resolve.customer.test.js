import { describe, expect, it } from 'vitest';
import { customerSurveyConfig as cfg } from '@/config/luandaCustomerSurvey';
import { CUSTOMER_HAPPY, idsOf, resolveWith } from '../testHelpers.js';

const without = (obj, ...keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

describe('customer survey', () => {
  it('T01: defines exactly the 28 source questions, in order, with the expected ids', () => {
    const asked = cfg.questions.filter((x) => x.type !== 'DERIVED');
    expect(asked.map((x) => x.number)).toEqual(Array.from({ length: 28 }, (_, i) => i + 1));
    expect(asked.map((x) => x.id)).toEqual([
      'municipality', 'neighbourhood', 'sex', 'age_range', 'phone_type',
      'known_operators', 'used_operators', 'main_voice_operator', 'main_data_operator',
      'main_sim_reasons', 'voice_spend', 'data_spend', 'satisfaction',
      'why_not_africell', 'why_started_africell', 'topup_methods', 'offer_channels',
      'payment_accounts', 'why_no_afrimoney', 'cash_difficulties',
      'rank_voice_quality', 'rank_data_quality', 'rank_coverage', 'rank_cheapest_calls',
      'rank_cheapest_data', 'rank_voucher_access', 'rank_mm_agent_access', 'rank_customer_service',
    ]);
  });

  it('exact option counts from the source (Q5,6,7,10,14,15,17,18,19,20)', () => {
    const n = (id) => cfg.byId[id].options.length;
    expect([n('phone_type'), n('known_operators'), n('used_operators')]).toEqual([2, 3, 3]);
    expect(n('main_sim_reasons')).toBe(11); // 10 reasons + Outro
    expect(n('why_not_africell')).toBe(12); // 11 + Outro
    expect(n('why_started_africell')).toBe(11); // 10 + Outro
    expect(n('offer_channels')).toBe(13); // 12 + Outro
    expect(n('payment_accounts')).toBe(5);
    expect(n('why_no_afrimoney')).toBe(8); // 7 + Outro
    expect(n('cash_difficulties')).toBe(6); // none + 4 + Outro
    expect(cfg.byId.known_operators.options.map((o) => o.code)).toEqual(['UNITEL', 'AFRICELL', 'MOVICEL']);
  });

  it('happy path completes with only applicable answers', () => {
    const r = resolveWith(cfg, CUSTOMER_HAPPY);
    expect(r.errors).toEqual([]);
    expect(r.complete).toBe(true);
    expect(r.nextQuestionId).toBeNull();
    expect(Object.keys(r.state.answers).sort()).toEqual(Object.keys(CUSTOMER_HAPPY).sort());
    expect(idsOf(r)).not.toContain('why_not_africell');
    expect(idsOf(r)).not.toContain('why_no_afrimoney');
  });

  it('T02: single operator auto-fills Q8 and (flag off) still asks Q9; Q10 once', () => {
    const r = resolveWith(cfg, {
      known_operators: ['AFRICELL'], used_operators: ['AFRICELL'], main_data_operator: 'AFRICELL',
    });
    expect(r.autofilled.main_voice_operator).toBe('AFRICELL');
    expect(idsOf(r)).toContain('main_data_operator');
    expect(idsOf(r).filter((i) => i.startsWith('main_sim_reasons'))).toEqual(['main_sim_reasons:AFRICELL']);
    expect(idsOf(r)).toContain('voice_spend');
    expect(idsOf(r)).toContain('data_spend');
  });

  it('T03: no mobile data hides Q12 and Q10 is not asked for NO_DATA', () => {
    const r = resolveWith(cfg, {
      known_operators: ['UNITEL'], used_operators: ['UNITEL'], main_data_operator: 'NO_DATA',
    });
    expect(idsOf(r)).not.toContain('data_spend');
    expect(idsOf(r).filter((i) => i.startsWith('main_sim_reasons'))).toEqual(['main_sim_reasons:UNITEL']);
  });

  it('T04: different voice and data operators ask Q10 for both', () => {
    const r = resolveWith(cfg, CUSTOMER_HAPPY);
    expect(idsOf(r).filter((i) => i.startsWith('main_sim_reasons'))).toEqual([
      'main_sim_reasons:UNITEL', 'main_sim_reasons:AFRICELL',
    ]);
  });

  it('T05: same voice and data operator asks Q10 once', () => {
    const r = resolveWith(cfg, { ...CUSTOMER_HAPPY, main_data_operator: 'UNITEL' });
    expect(idsOf(r).filter((i) => i.startsWith('main_sim_reasons'))).toEqual(['main_sim_reasons:UNITEL']);
  });

  it('T06: removing an operator from Q7 drops every dependent answer', () => {
    const r = resolveWith(
      cfg,
      { ...CUSTOMER_HAPPY, used_operators: ['UNITEL'] },
      {},
      { voice_spend: JSON.stringify('UNITEL'), data_spend: JSON.stringify('AFRICELL') },
    );
    const a = r.state.answers;
    expect(a['satisfaction:AFRICELL']).toBeUndefined();
    expect(a['main_sim_reasons:AFRICELL']).toBeUndefined();
    expect(a.main_data_operator).toBeUndefined(); // AFRICELL no longer a valid option
    expect(a.data_spend).toBeUndefined();
    expect(a.why_started_africell).toBeUndefined();
    expect(r.nextQuestionId).toBe('main_data_operator');
    expect(r.complete).toBe(false);
  });

  it('T37: changing the main voice operator invalidates the spend answer', () => {
    const first = resolveWith(cfg, CUSTOMER_HAPPY);
    expect(first.state.answers.voice_spend).toBe('B_1000_2999');
    const changed = resolveWith(cfg, {
      ...first.state.answers, main_voice_operator: 'AFRICELL',
    }, first.state.other, first.state.bindings);
    expect(changed.state.answers.voice_spend).toBeUndefined();
    expect(changed.nextQuestionId).toBe('voice_spend');
  });

  it('T07: exclusive "Nenhuma" / "Sem dificuldades" behave as exclusive', () => {
    const last = resolveWith(cfg, { payment_accounts: ['AFRIMONEY', 'NONE'] });
    expect(last.state.answers.payment_accounts).toEqual(['NONE']);
    const first = resolveWith(cfg, { payment_accounts: ['NONE', 'AFRIMONEY'] });
    expect(first.state.answers.payment_accounts).toEqual(['AFRIMONEY']);
    const q20 = resolveWith(cfg, { payment_accounts: ['E_KWANZA'], cash_difficulties: ['DELAYS', 'NONE'] });
    expect(q20.state.answers.cash_difficulties).toEqual(['NONE']);
  });

  it('T08: Q19 whenever Afrimoney is absent (even with other accounts or Nenhuma); Q20 needs an account', () => {
    const other = resolveWith(cfg, { payment_accounts: ['UNITEL_MONEY'] });
    expect(idsOf(other)).toContain('why_no_afrimoney');
    expect(idsOf(other)).toContain('cash_difficulties');
    const none = resolveWith(cfg, { payment_accounts: ['NONE'] });
    expect(idsOf(none)).toContain('why_no_afrimoney');
    expect(idsOf(none)).not.toContain('cash_difficulties');
    const afri = resolveWith(cfg, { payment_accounts: ['AFRIMONEY'] });
    expect(idsOf(afri)).not.toContain('why_no_afrimoney');
  });

  it('Q14 only for Africell known and not used; Q15 for users', () => {
    const r = resolveWith(cfg, { known_operators: ['AFRICELL', 'UNITEL'], used_operators: ['UNITEL'] });
    expect(idsOf(r)).toContain('why_not_africell');
    expect(idsOf(r)).not.toContain('why_started_africell');
  });

  it('"Outro" requires text and the text is dropped when Outro is deselected', () => {
    const missing = resolveWith(cfg, { municipality: 'OTHER' });
    expect(missing.errors.find((e) => e.id === 'municipality')?.code).toBe('other_required');
    const ok = resolveWith(cfg, { municipality: 'OTHER' }, { municipality: ' Icolo e Bengo ' });
    expect(ok.state.other.municipality).toBe('Icolo e Bengo');
    const dropped = resolveWith(cfg, { municipality: 'VIANA' }, { municipality: 'x' });
    expect(dropped.state.other.municipality).toBeUndefined();
  });

  it('T47: Q7 not a subset of Q6 gives a soft warning only', () => {
    const r = resolveWith(cfg, { known_operators: ['UNITEL'], used_operators: ['UNITEL', 'MOVICEL'] });
    expect(r.warnings.map((w) => w.id)).toContain('used_not_known');
    expect(r.errors.find((e) => e.code === 'used_not_known')).toBeUndefined();
    const clean = resolveWith(cfg, CUSTOMER_HAPPY);
    expect(clean.warnings).toEqual([]);
  });

  it('rejects options that are not in the source (no extra "Outro" for Q5-Q7)', () => {
    const r = resolveWith(cfg, { phone_type: ['TABLET'], known_operators: ['OTHER'], used_operators: ['OTHER'] });
    expect(r.state.answers.phone_type).toBeUndefined();
    expect(r.state.answers.known_operators).toBeUndefined();
    expect(r.state.answers.used_operators).toBeUndefined();
  });

  it('removing a required answer reports it and points to it', () => {
    const r = resolveWith(cfg, without(CUSTOMER_HAPPY, 'rank_coverage'));
    expect(r.complete).toBe(false);
    expect(r.nextQuestionId).toBe('rank_coverage');
  });
});
