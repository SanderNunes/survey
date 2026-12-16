// Turns a stored result envelope into readable rows for the admin record view:
// question label -> answer label (never codes). Pure; no storage or network.
import { getSurvey } from '../registry.js';

const OPERATOR_FALLBACK = { UNITEL: 'Unitel', AFRICELL: 'Africell', MOVICEL: 'Movicel' };

function questionLabel(config, answer) {
  const templateId = answer.template_id ?? String(answer.id).split(':')[0];
  const def = config?.questions?.find((q) => q.id === templateId);
  const key = String(answer.id).includes(':') ? String(answer.id).split(':')[1] : undefined;
  const opName = key ? (config?.operatorLabels?.[key] ?? OPERATOR_FALLBACK[key] ?? key) : undefined;
  const label = def?.label ? def.label.replace('{operator}', opName ?? '') : templateId;
  return { label: label.trim(), def };
}

function gridText(def, cells) {
  return Object.entries(cells)
    .map(([fieldId, cell]) => {
      const f = def?.fields?.find((x) => x.id === fieldId);
      const value = cell && typeof cell === 'object' ? cell.label : cell;
      return `${f?.label ?? fieldId}: ${value}`;
    })
    .join('; ');
}

function answerText(answer, def) {
  const v = answer.answer;
  switch (answer.type) {
    case 'SC':
    case 'LIK': {
      const base = v?.label ?? String(v);
      return answer.other_text ? `${base} (${answer.other_text})` : base;
    }
    case 'MC': {
      const base = (v ?? []).map((x) => x.label).join(', ');
      return answer.other_text ? `${base} (${answer.other_text})` : base;
    }
    case 'GRID':
      return gridText(def, v ?? {});
    case 'GPS':
      return v?.status === 'captured'
        ? `${v.latitude}, ${v.longitude} (±${Math.round(v.accuracy_m)} m)`
        : String(v?.status ?? '');
    case 'PHOTO':
      return v?.attachment_id ? 'Fotografia anexada' : '';
    case 'NUM':
      return def?.unit ? `${v} ${def.unit}` : String(v);
    default:
      return typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v ?? '');
  }
}

/** @returns {Array<{section: string, number: number|null, question: string, answer: string}>} */
export function describeEnvelope(envelope) {
  let config = null;
  try {
    config = getSurvey(envelope?.survey_type).config;
  } catch {
    config = null;
  }
  return (envelope?.answers ?? []).map((a) => {
    const { label, def } = questionLabel(config, a);
    const section = config?.sections?.find((s) => s.id === def?.section)?.title ?? '';
    return { id: a.id, type: a.type, section, number: a.number ?? null, question: label, answer: answerText(a, def), raw: a };
  });
}
