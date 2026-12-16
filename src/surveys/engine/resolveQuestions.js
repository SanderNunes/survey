// Dependency-ordered questionnaire resolution.
//
// One pass, in topological order of the config:
//   derived values -> visibility -> autofill -> repeat expansion -> option
//   resolution -> normalisation / binding reconciliation of each answer.
// Passes repeat until the state stops changing (bounded), then validation and
// navigation are computed. Pure and deterministic: resolving an already
// resolved state returns the same state.

import { makeContext } from './evaluateConditions.js';
import { expandKeys, instanceId, resolveFields, resolveOptions } from './expandQuestions.js';
import { normalizeAnswer, normalizeOther } from './reconcileResponses.js';
import { validateResponses } from './validateResponses.js';

export const MAX_PASSES = 10;

const EMPTY_STATE = () => ({ answers: {}, other: {}, bindings: {} });

export function emptyState() {
  return EMPTY_STATE();
}

function settle(config, state, onRead) {
  // Topological sweep: normalised answers are attached to `live` as each
  // instance is produced so dependants only ever see applicable values.
  const live = Object.create(null);
  const derived = {};
  const autofilled = {};
  const instances = [];
  const next = EMPTY_STATE();

  for (const id of config.order) {
    const def = config.byId[id];
    const ctx = makeContext(live, id, onRead);

    if (def.type === 'DERIVED') {
      const v = def.derive(ctx);
      derived[id] = v;
      live[id] = v;
      continue;
    }

    const visible = def.showIf ? !!def.showIf(ctx) : true;
    if (!visible) {
      if (def.autofill) {
        const v = def.autofill(ctx);
        if (v !== undefined) {
          autofilled[id] = v;
          live[id] = v;
        }
      }
      continue;
    }

    const keys = def.repeatFor ? expandKeys(def, ctx) : [undefined];
    for (const key of keys) {
      const instId = instanceId(id, key);
      const options = resolveOptions(def, ctx, key);
      const fields = def.type === 'GRID' ? resolveFields(def, ctx, key) : [];
      instances.push({ instId, def, key, options, fields });

      let value = normalizeAnswer(def, state.answers[instId], { options, fields });

      if (value !== undefined && def.boundTo) {
        const current = JSON.stringify(live[def.boundTo] ?? null);
        const stored = state.bindings[instId];
        if (stored !== undefined && stored !== current) value = undefined;
        else next.bindings[instId] = current;
      }

      if (value !== undefined) {
        live[instId] = value;
        next.answers[instId] = value;
        const other = normalizeOther(def, value, state.other[instId]);
        if (other !== undefined) next.other[instId] = other;
      }
    }
  }

  // Deterministic ordering: config order, then key order.
  const rank = (instId) => {
    const [tid] = instId.split(':');
    return config.index[tid];
  };
  const sortKeys = (obj, rankFn) =>
    Object.fromEntries(
      Object.keys(obj)
        .map((k, i) => [k, i])
        .sort((a, b) => rankFn(a[0]) - rankFn(b[0]) || a[1] - b[1])
        .map(([k]) => [k, obj[k]]),
    );
  next.answers = sortKeys(next.answers, rank);
  next.other = sortKeys(next.other, rank);
  next.bindings = sortKeys(next.bindings, rank);

  instances.sort((a, b) => config.index[a.def.id] - config.index[b.def.id]);
  return { live, derived, autofilled, instances, next };
}

const sameState = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function canonicalise(input) {
  return {
    answers: { ...(input?.answers || {}) },
    other: { ...(input?.other || {}) },
    bindings: { ...(input?.bindings || {}) },
  };
}

/**
 * @param {object} config  result of defineSurvey()
 * @param {{answers?, other?, bindings?}} [input]  interviewer state
 * @param {{onRead?: Function}} [opts]
 */
export function resolveQuestions(config, input, opts = {}) {
  let state = canonicalise(input);
  let result;
  let passes = 0;

  for (;;) {
    passes += 1;
    result = settle(config, state, opts.onRead);
    if (sameState(result.next, state)) break;
    state = result.next;
    if (passes >= MAX_PASSES) {
      throw new Error(`Survey "${config.type}" did not stabilise within ${MAX_PASSES} passes`);
    }
  }

  const { live, derived, autofilled, instances } = result;
  const makeCtx = (owner) => makeContext(live, owner, opts.onRead);
  const { errors, warnings } = validateResponses(config, instances, state, makeCtx);

  const errorsById = {};
  for (const e of errors) (errorsById[e.id.split('.')[0]] ||= []).push(e);

  const questions = instances.map((inst) => {
    const { def, instId, key } = inst;
    const value = state.answers[instId];
    const label =
      key !== undefined && def.label
        ? def.label.replace('{operator}', config.operatorLabels?.[key] ?? key)
        : def.label;
    return {
      id: instId,
      templateId: def.id,
      key,
      number: def.number,
      section: def.section,
      type: def.type,
      label,
      options: inst.options,
      fields: inst.fields,
      other: !!def.other,
      inputMode: def.inputMode,
      placeholder: def.placeholder,
      min: def.min,
      max: def.max,
      maxLength: def.maxLength,
      integer: def.integer,
      unit: def.unit,
      exclusive: def.exclusive || [],
      required: def.required !== false,
      value,
      otherText: state.other[instId],
      answered: value !== undefined,
      valid: value !== undefined && !errorsById[instId],
      errors: errorsById[instId] || [],
    };
  });

  const total = questions.length;
  const done = questions.filter((q) => q.valid).length;
  const first = questions.find((q) => !q.valid);

  return {
    state,
    autofilled,
    derived,
    questions,
    errors,
    warnings,
    complete: errors.length === 0 && questions.every((q) => q.valid || !q.required),
    nextQuestionId: first ? first.id : null,
    progress: { answered: done, total },
    passes,
  };
}
