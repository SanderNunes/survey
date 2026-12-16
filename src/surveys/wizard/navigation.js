// Pure navigation and review helpers for the wizard (no React).

export const stepIds = (resolved) => resolved.questions.map((q) => q.id);

export function nextStep(resolved, currentId) {
  const ids = stepIds(resolved);
  const i = ids.indexOf(currentId);
  if (i === -1) return ids[0] ?? null;
  return ids[i + 1] ?? null; // null => go to review
}

export function prevStep(resolved, currentId) {
  const ids = stepIds(resolved);
  const i = ids.indexOf(currentId);
  if (i <= 0) return null;
  return ids[i - 1];
}

/**
 * After an answer changed, keep the interviewer on the same question when it
 * still applies; otherwise move to the nearest applicable question (the next
 * one that survived, else the closest previous one, else the first).
 */
export function repositionAfterChange(resolved, currentId, previousIds) {
  const ids = stepIds(resolved);
  if (ids.length === 0) return null;
  if (ids.includes(currentId)) return currentId;
  const at = previousIds.indexOf(currentId);
  if (at !== -1) {
    for (let i = at + 1; i < previousIds.length; i += 1) if (ids.includes(previousIds[i])) return previousIds[i];
    for (let i = at - 1; i >= 0; i -= 1) if (ids.includes(previousIds[i])) return previousIds[i];
  }
  return ids[0];
}

/** Whether "Seguinte" is enabled for this question. */
export function canAdvance(question) {
  if (!question) return false;
  if (question.valid) return true;
  return question.required === false && !question.answered && question.errors.length === 0;
}

const labelOf = (options, code) => options?.find((o) => o.code === code)?.label ?? String(code);

const formatNumber = (n) => n.toLocaleString('pt-PT');

function displayGrid(q) {
  const cells = q.value;
  return q.fields
    .filter((f) => cells[f.id] !== undefined)
    .map((f) => {
      const v = cells[f.id];
      const shown = f.type === 'NUM' ? formatNumber(v) : labelOf(f.options, v);
      return `${f.label}: ${shown}`;
    })
    .join('\n');
}

function displayValue(q) {
  const v = q.value;
  const withOther = (code) =>
    code === 'OTHER' && q.otherText ? `Outro: ${q.otherText}` : labelOf(q.options, code);
  switch (q.type) {
    case 'SC':
    case 'LIK':
      return withOther(v);
    case 'MC':
      return v.map(withOther).join(', ');
    case 'NUM':
      return q.unit ? `${formatNumber(v)} ${q.unit}` : formatNumber(v);
    case 'GRID':
      return displayGrid(q);
    case 'GPS':
      return v.status === 'captured'
        ? `${v.latitude.toFixed(4)}, ${v.longitude.toFixed(4)} (±${Math.round(v.accuracy_m)} m)`
        : `Sem GPS: ${v.exception_reason ?? ''}`.trim();
    case 'PHOTO':
      return 'Fotografia anexada';
    default:
      return String(v);
  }
}

/**
 * Review screen model: only applicable answers, labels not codes, grouped by
 * section in questionnaire order. Auto-filled answers are shown and flagged.
 */
export function buildReviewModel(config, resolved) {
  const items = [];

  for (const q of resolved.questions) {
    if (!q.answered) {
      items.push({ id: q.id, order: config.index[q.templateId], number: q.number, section: q.section, label: q.label, display: null, autofilled: false, errors: q.errors });
      continue;
    }
    items.push({
      id: q.id, order: config.index[q.templateId], number: q.number, section: q.section,
      label: q.label, display: displayValue(q), autofilled: false, errors: q.errors,
    });
  }

  for (const [templateId, code] of Object.entries(resolved.autofilled)) {
    const def = config.byId[templateId];
    items.push({
      id: templateId, order: config.index[templateId], number: def.number, section: def.section,
      label: def.label, display: config.operatorLabels?.[code] ?? labelOf(def.options, code),
      autofilled: true, errors: [],
    });
  }

  items.sort((a, b) => a.order - b.order);

  const sections = (config.sections || [])
    .map((s) => ({ id: s.id, title: s.title, items: items.filter((i) => i.section === s.id) }))
    .filter((s) => s.items.length > 0);

  return { sections, errors: resolved.errors, warnings: resolved.warnings, complete: resolved.complete };
}
