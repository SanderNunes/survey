// Evaluation context handed to showIf / derive / autofill / optionsFn.
// All reads go through `get`, which lets tests verify that a function reads
// only the ids declared in the question's `dependsOn`.

const isEmpty = (v) =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

/**
 * @param {Record<string, any>} live  values of everything currently applicable
 * @param {string} owner              id of the question whose function runs
 * @param {(owner: string, readId: string) => void} [onRead]
 */
export function makeContext(live, owner, onRead) {
  const read = (id, key) => {
    if (onRead) onRead(owner, id);
    return live[key === undefined ? id : `${id}:${key}`];
  };
  return {
    get: read,
    /** value as an array ([] when absent) */
    arr(id, key) {
      const v = read(id, key);
      if (isEmpty(v)) return [];
      return Array.isArray(v) ? v : [v];
    },
    has(id, key) {
      return !isEmpty(read(id, key));
    },
  };
}
