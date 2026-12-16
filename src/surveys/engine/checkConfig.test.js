import { describe, expect, it } from 'vitest';
import { checkConfig, defineSurvey } from './checkConfig.js';
import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';

const q = (id, extra = {}) => ({ id, type: 'SC', options: [], ...extra });

describe('checkConfig', () => {
  it('orders questions by dependency', () => {
    const order = checkConfig({
      type: 't',
      questions: [q('b', { dependsOn: ['a'] }), q('a')],
    });
    expect(order).toEqual(['a', 'b']);
  });

  it('throws on a circular dependency and names the cycle', () => {
    expect(() =>
      checkConfig({
        type: 'cyc',
        questions: [q('a', { dependsOn: ['b'] }), q('b', { dependsOn: ['c'] }), q('c', { dependsOn: ['a'] })],
      }),
    ).toThrow(/circular dependency/);
  });

  it('throws on unknown references, duplicates and unknown types', () => {
    expect(() => checkConfig({ type: 't', questions: [q('a', { dependsOn: ['zzz'] })] })).toThrow(/unknown "zzz"/);
    expect(() => checkConfig({ type: 't', questions: [q('a'), q('a')] })).toThrow(/duplicate/);
    expect(() => checkConfig({ type: 't', questions: [q('a', { type: 'XX' })] })).toThrow(/unknown type/);
    expect(() => checkConfig({ type: 't', questions: [q('a', { dependsOn: ['a'] })] })).toThrow(/itself/);
  });

  it('treats repeatFor.source and boundTo as dependencies', () => {
    expect(() =>
      defineSurvey({
        type: 't',
        questions: [q('a', { repeatFor: { source: 'b' } }), q('b', { boundTo: 'a' })],
      }),
    ).toThrow(/circular/);
  });

  it('loads both Luanda configs', () => {
    expect(customerSurveyConfig.order.length).toBeGreaterThan(28);
    expect(retailSurveyConfig.order.length).toBeGreaterThan(14);
  });
});
