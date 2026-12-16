import { describe, expect, it } from 'vitest';
import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';
import { CUSTOMER_HAPPY, RETAIL_HAPPY, resolveWith } from '../testHelpers.js';

// Small seeded PRNG so failures are reproducible.
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mutate(rand, answers, config) {
  const next = { ...answers };
  const keys = Object.keys(next);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const action = rand();
  if (action < 0.4 && keys.length) {
    delete next[pick(keys)];
  } else if (action < 0.8) {
    const def = pick(config.questions.filter((q) => q.options && q.type === 'MC' && q.repeatFor === undefined));
    const codes = def.options.map((o) => o.code);
    const n = 1 + Math.floor(rand() * Math.min(3, codes.length));
    next[def.id] = Array.from({ length: n }, () => pick(codes));
  } else {
    const def = pick(config.questions.filter((q) => q.type === 'SC' && q.options && !q.repeatFor));
    next[def.id] = pick(def.options.map((o) => o.code));
  }
  return next;
}

describe.each([
  ['customer', customerSurveyConfig, CUSTOMER_HAPPY],
  ['retail', retailSurveyConfig, RETAIL_HAPPY],
])('T46 determinism: %s', (_name, config, happy) => {
  it('resolving twice, and resolving a resolved state, gives identical output', () => {
    const rand = mulberry32(1234);
    let answers = { ...happy };
    for (let i = 0; i < 300; i++) {
      answers = mutate(rand, answers, config);
      const a = resolveWith(config, answers);
      const b = resolveWith(config, answers);
      expect(b).toEqual(a);
      const again = resolveWith(config, a.state.answers, a.state.other, a.state.bindings);
      expect(again.state).toEqual(a.state);
      expect(again.questions.map((q) => q.id)).toEqual(a.questions.map((q) => q.id));
      expect(a.passes).toBeLessThanOrEqual(10);
      // output never contains an answer for a question that is not applicable
      const ids = new Set(a.questions.map((q) => q.id));
      for (const k of Object.keys(a.state.answers)) expect(ids.has(k)).toBe(true);
      answers = a.state.answers;
    }
  });

  it('key order of the input does not affect the result', () => {
    const reversed = Object.fromEntries(Object.entries(happy).reverse());
    // `passes` is a convergence diagnostic, not part of the resolved output.
    const strip = (r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'passes'));
    expect(strip(resolveWith(config, reversed))).toEqual(strip(resolveWith(config, happy)));
  });
});
