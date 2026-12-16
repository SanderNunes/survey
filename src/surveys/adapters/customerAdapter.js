import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { buildResultEnvelope } from '../engine/resultEnvelope.js';

/** Storage-neutral {code,label} envelope for a resolved customer survey. */
export const toCustomerResult = (resolved, opts) =>
  buildResultEnvelope(customerSurveyConfig, resolved, opts);
