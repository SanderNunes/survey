// Load-time validation of a questionnaire config.
// Verifies ids and references, builds the dependency graph and returns a
// topological evaluation order. Circular dependencies are a hard error.

export const QUESTION_TYPES = new Set([
  'SC', 'MC', 'TXT', 'NUM', 'LIK', 'GRID', 'GPS', 'PHOTO', 'DERIVED',
]);

function depsOf(q) {
  const deps = new Set(q.dependsOn || []);
  if (q.repeatFor?.source) deps.add(q.repeatFor.source);
  if (q.boundTo) deps.add(q.boundTo);
  return deps;
}

function findCycle(ids, depsById) {
  const state = new Map(); // 1 = visiting, 2 = done
  const stack = [];
  const visit = (id) => {
    if (state.get(id) === 2) return null;
    if (state.get(id) === 1) {
      return [...stack.slice(stack.indexOf(id)), id];
    }
    state.set(id, 1);
    stack.push(id);
    for (const dep of depsById.get(id)) {
      const cycle = visit(dep);
      if (cycle) return cycle;
    }
    stack.pop();
    state.set(id, 2);
    return null;
  };
  for (const id of ids) {
    const cycle = visit(id);
    if (cycle) return cycle;
  }
  return null;
}

/**
 * @returns {string[]} question ids in dependency order (stable w.r.t. config order)
 * @throws {Error} on duplicate ids, unknown references, unknown types or cycles
 */
export function checkConfig(config) {
  const errors = [];
  const ids = [];
  const known = new Set();

  for (const q of config.questions || []) {
    if (!q.id || typeof q.id !== 'string') {
      errors.push('question without id');
      continue;
    }
    if (q.id.includes(':')) errors.push(`id "${q.id}" must not contain ":"`);
    if (known.has(q.id)) errors.push(`duplicate id "${q.id}"`);
    known.add(q.id);
    ids.push(q.id);
    if (!QUESTION_TYPES.has(q.type)) errors.push(`"${q.id}" has unknown type "${q.type}"`);
    if (q.type === 'DERIVED' && typeof q.derive !== 'function') {
      errors.push(`derived "${q.id}" needs a derive function`);
    }
  }

  const depsById = new Map();
  for (const q of config.questions || []) {
    if (!q.id) continue;
    const deps = depsOf(q);
    for (const dep of deps) {
      if (dep === q.id) errors.push(`"${q.id}" depends on itself`);
      else if (!known.has(dep)) errors.push(`"${q.id}" depends on unknown "${dep}"`);
    }
    depsById.set(q.id, new Set([...deps].filter((d) => known.has(d) && d !== q.id)));
  }

  for (const check of config.softChecks || []) {
    for (const dep of check.dependsOn || []) {
      if (!known.has(dep)) errors.push(`soft check "${check.id}" depends on unknown "${dep}"`);
    }
  }

  if (errors.length) {
    throw new Error(`Invalid survey config "${config.type}": ${errors.join('; ')}`);
  }

  const cycle = findCycle(ids, depsById);
  if (cycle) {
    throw new Error(
      `Invalid survey config "${config.type}": circular dependency ${cycle.join(' -> ')}`,
    );
  }

  const order = [];
  const done = new Set();
  while (order.length < ids.length) {
    const next = ids.find(
      (id) => !done.has(id) && [...depsById.get(id)].every((d) => done.has(d)),
    );
    order.push(next);
    done.add(next);
  }
  return order;
}

/** Validates a config and returns a frozen, indexed copy ready for the engine. */
export function defineSurvey(raw) {
  const order = checkConfig(raw);
  const byId = Object.create(null);
  const index = Object.create(null);
  raw.questions.forEach((q, i) => {
    byId[q.id] = q;
    index[q.id] = i;
  });
  return Object.freeze({ ...raw, order, byId, index });
}
