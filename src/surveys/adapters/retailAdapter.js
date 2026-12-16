import { retailSurveyConfig } from '@/config/luandaRetailSurvey';
import { buildResultEnvelope } from '../engine/resultEnvelope.js';

/** Storage-neutral {code,label} envelope for a resolved retail survey. */
export const toRetailResult = (resolved, opts) =>
  buildResultEnvelope(retailSurveyConfig, resolved, opts);
