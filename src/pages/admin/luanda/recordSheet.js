import { describeEnvelope } from '@/surveys/admin/answerLabels';
import { SURVEY_NAME } from './common';

/** One worksheet with a row per interview and a column per question (export and pre-delete backup). */
export function recordSheet(records, flags) {
  const data = records.map((r) => ({
    SurveyId: r.survey_id, Tipo: SURVEY_NAME[r.survey_type] ?? r.survey_type, Entrevistador: r.interviewer || r.owner_id,
    Inicio: r.started_at, Fim: r.completed_at, Sinalizacoes: (flags.get(r.survey_id) ?? []).map((f) => f.message).join('; '),
    ...Object.fromEntries(describeEnvelope(r.envelope).map((a) => [`${a.number ?? ''} ${a.question}`.trim(), a.answer])),
  }));
  const head = [...new Set(data.flatMap((d) => Object.keys(d)))];
  return { name: 'Luanda', rows: [head, ...data.map((d) => head.map((k) => d[k] ?? ''))] };
}
