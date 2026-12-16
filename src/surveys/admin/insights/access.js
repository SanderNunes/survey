// Read-only accessors over the stored result envelope (never over live engine state).
// Unanswered is always `null`/`undefined`, never 0 or ''. Pure.
import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig } from '@/config/luandaRetailSurvey';

const CONFIGS = { luanda_customer: customerSurveyConfig, luanda_retail: retailSurveyConfig };
const find = (rec, id) => rec.envelope?.answers?.find((a) => a.id === id);

/** {code,label} of a single-choice / Likert answer, or null. */
export function single(rec, id) {
  const v = find(rec, id)?.answer;
  if (v && typeof v === 'object' && !Array.isArray(v) && 'code' in v) return { code: v.code, label: v.label };
  return autofilled(rec, id);
}
// A respondent who uses a single operator has it filled in by the questionnaire (Q8, Q9) rather
// than asked; that is a real fact about them, so analysis counts it.
function autofilled(rec, id) {
  const code = rec.envelope?.autofilled?.[id];
  if (typeof code !== 'string') return null;
  const def = CONFIGS[rec.survey_type]?.questions?.find((q) => q.id === id);
  const label = def?.options?.find((o) => o.code === code)?.label ?? CONFIGS[rec.survey_type]?.operatorLabels?.[code] ?? code;
  return { code, label };
}
/** [{code,label}] of a multiple-choice answer, or null when the question was not answered. */
export function multi(rec, id) {
  const v = find(rec, id)?.answer;
  return Array.isArray(v) ? v.map((x) => ({ code: x.code, label: x.label })) : null;
}
export const codeOf = (rec, id) => single(rec, id)?.code ?? null;
export const codesOf = (rec, id) => multi(rec, id)?.map((x) => x.code) ?? null;

/** {code,label} of one field of a grid instance, or null. */
export function cell(rec, id, field) {
  const c = find(rec, id)?.answer?.[field];
  return c && typeof c === 'object' && 'code' in c ? { code: c.code, label: c.label } : null;
}
const toNum = (v) => (v === null || v === undefined || v === '' || typeof v === 'object' ? null : (Number.isFinite(Number(v)) ? Number(v) : null));
/** Numeric answer, or null when unanswered (so "unknown" never becomes 0). */
export const number = (rec, id) => toNum(find(rec, id)?.answer);
export const cellNumber = (rec, id, field) => toNum(find(rec, id)?.answer?.[field]);

/** Questionnaire text for a template id from the (Portuguese) config. */
export function questionText(config, templateId, operatorCode) {
  const def = config?.questions?.find((q) => q.id === templateId);
  const op = operatorCode ? (config.operatorLabels?.[operatorCode] ?? operatorCode) : '';
  return def?.label ? def.label.replace('{operator}', op).trim() : templateId;
}
export const questionNumber = (config, templateId) => config?.questions?.find((q) => q.id === templateId)?.number ?? null;
