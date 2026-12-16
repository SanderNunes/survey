// Expands repeated question templates (e.g. one satisfaction question per
// operator) into instances with stable ids such as "satisfaction:UNITEL".

export const instanceId = (templateId, key) =>
  key === undefined ? templateId : `${templateId}:${key}`;

/**
 * Keys for a repeat template, ordered by `repeatFor.order` when given so the
 * result never depends on the order the interviewer ticked options.
 */
export function expandKeys(def, ctx) {
  const source = ctx.arr(def.repeatFor.source).map(String);
  const unique = [...new Set(source)];
  const order = def.repeatFor.order;
  if (!order) return unique;
  return order.filter((code) => unique.includes(code));
}

export function resolveOptions(def, ctx, key) {
  if (typeof def.optionsFn === 'function') return def.optionsFn(ctx, key) || [];
  return def.options || [];
}

/** Visible grid fields for one instance. */
export function resolveFields(def, ctx, key) {
  return (def.fields || [])
    .filter((f) => (f.showIf ? !!f.showIf(ctx, key) : true))
    .map((f) => ({
      ...f,
      options: typeof f.optionsFn === 'function' ? f.optionsFn(ctx, key) : f.options,
    }));
}
