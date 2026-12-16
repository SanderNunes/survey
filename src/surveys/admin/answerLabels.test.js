import { describe, it, expect } from 'vitest';
import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';
import { buildResultEnvelope } from '../engine/resultEnvelope.js';
import { CUSTOMER_HAPPY, RETAIL_HAPPY, resolveWith } from '../testHelpers.js';
import { describeEnvelope } from './answerLabels.js';

describe('describeEnvelope', () => {
  it('shows customer answers with labels, not codes, and operator names on repeats', () => {
    const env = buildResultEnvelope(customerSurveyConfig, resolveWith(customerSurveyConfig, CUSTOMER_HAPPY));
    const rows = describeEnvelope(env);
    const text = JSON.stringify(rows);
    expect(rows.length).toBe(env.answers.length);
    expect(rows.find((r) => r.question === 'Município').answer).toBe('Luanda');
    expect(rows.some((r) => r.question.includes('SIM Africell'))).toBe(true);
    expect(text).not.toContain('{operator}');
    expect(text).not.toContain('[object Object]');
  });
  it('describes retail grid, GPS and photo', () => {
    const env = buildResultEnvelope(retailSurveyConfig, resolveWith(retailSurveyConfig, RETAIL_HAPPY));
    const rows = describeEnvelope(env);
    expect(rows.some((r) => /±\d+ m/.test(r.answer))).toBe(true);
    expect(rows.some((r) => r.answer === 'Fotografia anexada')).toBe(true);
    expect(JSON.stringify(rows)).not.toContain('[object Object]');
  });
  it('tolerates an unknown survey type', () => {
    expect(describeEnvelope({ survey_type: 'x', answers: [{ id: 'a', type: 'TXT', answer: 'ok' }] })[0].answer).toBe('ok');
  });
});
