// Allowlist of Luanda questionnaires. Presentation/routing metadata only; no
// storage destinations live here (those are defined in Phase 4 and must be
// re-validated by the managed services, never chosen by the client).

import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';

export const surveyRegistry = Object.freeze({
  luanda_customer: Object.freeze({
    version: customerSurveyConfig.version,
    title: customerSurveyConfig.title,
    config: customerSurveyConfig,
  }),
  luanda_retail: Object.freeze({
    version: retailSurveyConfig.version,
    title: retailSurveyConfig.title,
    config: retailSurveyConfig,
  }),
});

export function getSurvey(type) {
  if (!Object.prototype.hasOwnProperty.call(surveyRegistry, type)) {
    throw new Error(`Unknown survey type "${type}"`);
  }
  return surveyRegistry[type];
}
