import { describe, expect, it } from 'vitest';
import { customerSurveyConfig, } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';
import { defineSurvey } from './checkConfig.js';
import { isDraftCompatible, makeDraft } from './drafts.js';
import { buildResultEnvelope } from './resultEnvelope.js';
import { resolveQuestions } from './resolveQuestions.js';
import { getSurvey, surveyRegistry } from '../registry.js';
import { CUSTOMER_HAPPY, RETAIL_HAPPY } from '../testHelpers.js';

describe('T26 drafts', () => {
  const draft = makeDraft(customerSurveyConfig, { answers: {}, other: {}, bindings: {} }, { now: 'x' });

  it('resumes only against the same type, survey version and schema version', () => {
    expect(isDraftCompatible(draft, customerSurveyConfig)).toEqual({ ok: true });
    expect(isDraftCompatible(draft, retailSurveyConfig).reason).toBe('survey_type_mismatch');
    const v2 = defineSurvey({ ...customerSurveyConfig, version: 2, questions: customerSurveyConfig.questions });
    expect(isDraftCompatible(draft, v2).reason).toBe('survey_version_mismatch');
    const s2 = defineSurvey({ ...customerSurveyConfig, schemaVersion: 2, questions: customerSurveyConfig.questions });
    expect(isDraftCompatible(draft, s2).reason).toBe('schema_version_mismatch');
    expect(isDraftCompatible(null, customerSurveyConfig).ok).toBe(false);
  });
});

describe('registry and result envelope', () => {
  it('allowlists exactly the two Luanda types', () => {
    expect(Object.keys(surveyRegistry)).toEqual(['luanda_customer', 'luanda_retail']);
    expect(() => getSurvey('legacy_cabinda')).toThrow(/Unknown survey type/);
    expect(() => getSurvey('__proto__')).toThrow();
  });

  it('stores code and label for choices and keeps grid cells structured', () => {
    const c = buildResultEnvelope(customerSurveyConfig, resolveQuestions(customerSurveyConfig, { answers: CUSTOMER_HAPPY }));
    expect(c.complete).toBe(true);
    expect(c.answers.find((a) => a.id === 'municipality').answer).toEqual({ code: 'LUANDA', label: 'Luanda' });
    expect(c.answers.find((a) => a.id === 'satisfaction:UNITEL').answer.code).toBe(4);
    const r = buildResultEnvelope(retailSurveyConfig, resolveQuestions(retailSurveyConfig, { answers: RETAIL_HAPPY }));
    const grid = r.answers.find((a) => a.id === 'daily_sales:AFRICELL').answer;
    expect(grid.sims_sold).toBe(3);
    expect(grid.evc_band).toEqual({ code: 'LT_5000', label: 'Menos de 5.000 Kz' });
    expect(r.survey_version).toBe(1);
  });
});
