// Interview-time duplicate warning for the retail survey. Soft only: it never
// blocks completion (revisits to an outlet are legitimate). It can only see the
// signed-in interviewer's own earlier interviews; duplicates across interviewers
// are found by the supervisor indicators (indicators.js).
import { closeFixes } from './geo.js';
import { THRESHOLDS } from './thresholds.js';

/**
 * @param {{phone?: string, gps?: object}} current   the interview under review
 * @param {Array<{survey_id, phone?, gps?}>} signatures earlier own interviews
 * @returns {Array<{id, code, message}>} warnings in the engine's warning shape
 */
export function findPossibleDuplicates(current, signatures, th = THRESHOLDS) {
  const warnings = [];
  const samePhone = current.phone ? signatures.filter((s) => s.phone && s.phone === current.phone) : [];
  if (samePhone.length) {
    warnings.push({
      id: 'dup:phone', code: 'possible_duplicate_phone',
      message: 'Já registou uma entrevista com este telefone de vendedor. Se for outra visita, pode continuar.',
    });
  }
  const g = current.gps?.status === 'captured' ? current.gps : null;
  const near = g ? signatures.filter((s) => s.gps && closeFixes(g, s.gps, th.duplicateRadiusM, th.gps.warnUntilM)) : [];
  if (near.length) {
    warnings.push({
      id: 'dup:location', code: 'possible_duplicate_location',
      message: `Já registou uma entrevista a menos de ${th.duplicateRadiusM} m deste local. Se for outra visita, pode continuar.`,
    });
  }
  return warnings;
}
