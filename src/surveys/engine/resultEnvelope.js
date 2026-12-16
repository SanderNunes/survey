// Flattens a resolved questionnaire into a storage-neutral envelope.
// Every choice is stored as { code, label } so analysis uses stable codes and
// relabelling never splits categories. No storage or network code here.

const labelOf = (options, code) => options.find((o) => o.code === code)?.label ?? String(code);

function describe(q) {
  const base = {
    id: q.id,
    template_id: q.templateId,
    number: q.number,
    key: q.key ?? null,
    type: q.type,
  };
  const v = q.value;
  switch (q.type) {
    case 'SC':
    case 'LIK':
      return { ...base, answer: { code: v, label: labelOf(q.options, v) }, other_text: q.otherText ?? null };
    case 'MC':
      return {
        ...base,
        answer: v.map((code) => ({ code, label: labelOf(q.options, code) })),
        other_text: q.otherText ?? null,
      };
    case 'GRID': {
      const cells = {};
      for (const f of q.fields) {
        const cell = v[f.id];
        if (cell === undefined) continue;
        cells[f.id] = f.type === 'NUM' ? cell : { code: cell, label: labelOf(f.options || [], cell) };
      }
      return { ...base, answer: cells };
    }
    default:
      return { ...base, answer: v };
  }
}

export function buildResultEnvelope(config, resolved, { now } = {}) {
  return {
    survey_type: config.type,
    survey_version: config.version,
    schema_version: config.schemaVersion,
    complete: resolved.complete,
    completed_at: now ?? null,
    answers: resolved.questions.filter((q) => q.answered).map(describe),
    autofilled: resolved.autofilled,
    warnings: resolved.warnings,
  };
}
