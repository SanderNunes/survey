import { describe, expect, it } from 'vitest';
import { customerSurveyConfig as cfg } from '@/config/luandaCustomerSurvey';
import { CUSTOMER_HAPPY, resolveWith } from '../testHelpers.js';
import {
  buildReviewModel, canAdvance, nextStep, prevStep, repositionAfterChange, stepIds,
} from './navigation.js';

describe('wizard navigation', () => {
  const r = resolveWith(cfg, CUSTOMER_HAPPY);

  it('walks forward and back over repeated questions in order', () => {
    expect(nextStep(r, 'main_data_operator')).toBe('main_sim_reasons:UNITEL');
    expect(nextStep(r, 'main_sim_reasons:UNITEL')).toBe('main_sim_reasons:AFRICELL');
    expect(prevStep(r, 'main_sim_reasons:AFRICELL')).toBe('main_sim_reasons:UNITEL');
    expect(prevStep(r, stepIds(r)[0])).toBeNull();
  });

  it('goes to review (null) after the last question', () => {
    const ids = stepIds(r);
    expect(nextStep(r, ids[ids.length - 1])).toBeNull();
  });

  it('T06: repositions to the nearest applicable question when the current one disappears', () => {
    const before = stepIds(r);
    // interviewer is on the Africell satisfaction question, then removes Africell from Q7
    const after = resolveWith(cfg, { ...CUSTOMER_HAPPY, used_operators: ['UNITEL'] });
    const pos = repositionAfterChange(after, 'satisfaction:AFRICELL', before);
    expect(stepIds(after)).not.toContain('satisfaction:AFRICELL');
    expect(stepIds(after)).toContain(pos);
    expect(pos).not.toBe('satisfaction:AFRICELL');
    // keeps position when still applicable
    expect(repositionAfterChange(r, 'sex', before)).toBe('sex');
  });

  it('canAdvance requires a valid answer', () => {
    const empty = resolveWith(cfg, {});
    expect(canAdvance(empty.questions[0])).toBe(false);
    const ok = r.questions.find((q) => q.id === 'sex');
    expect(canAdvance(ok)).toBe(true);
    expect(canAdvance(undefined)).toBe(false);
    expect(canAdvance({ valid: false, required: false, answered: false, errors: [] })).toBe(true);
  });

  it('"Outro" without text cannot advance', () => {
    const o = resolveWith(cfg, { municipality: 'OTHER' });
    expect(canAdvance(o.questions.find((q) => q.id === 'municipality'))).toBe(false);
  });
});

describe('review model', () => {
  it('shows only applicable answers, with labels instead of codes', () => {
    const review = buildReviewModel(cfg, resolveWith(cfg, CUSTOMER_HAPPY));
    const all = review.sections.flatMap((s) => s.items);
    const byId = Object.fromEntries(all.map((i) => [i.id, i]));
    expect(byId.municipality.display).toBe('Luanda');
    expect(byId['satisfaction:AFRICELL'].display).toBe('5 Muito satisfeito');
    expect(byId.phone_type.display).toBe('Smartphone');
    expect(all.some((i) => i.id === 'why_not_africell')).toBe(false);
    expect(review.sections.map((s) => s.id)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(review.complete).toBe(true);
  });

  it('appends "Outro" text and flags auto-filled answers', () => {
    const resolved = resolveWith(
      cfg,
      { municipality: 'OTHER', known_operators: ['UNITEL'], used_operators: ['UNITEL'] },
      { municipality: 'Icolo e Bengo' },
    );
    const all = buildReviewModel(cfg, resolved).sections.flatMap((s) => s.items);
    expect(all.find((i) => i.id === 'municipality').display).toBe('Outro: Icolo e Bengo');
    const auto = all.find((i) => i.id === 'main_voice_operator');
    expect(auto).toMatchObject({ autofilled: true, display: 'Unitel' });
  });

  it('never lists stale answers after Q7 changes', () => {
    const stale = resolveWith(cfg, { ...CUSTOMER_HAPPY, used_operators: ['UNITEL'] });
    const all = buildReviewModel(cfg, stale).sections.flatMap((s) => s.items);
    expect(all.some((i) => i.id === 'satisfaction:AFRICELL' || i.id === 'main_sim_reasons:AFRICELL')).toBe(false);
    expect(all.find((i) => i.id === 'main_data_operator')?.display).toBeNull(); // asked again, unanswered
    expect(stale.complete).toBe(false);
  });
});
