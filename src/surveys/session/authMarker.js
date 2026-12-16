// Remembers when the owner last obtained a token ONLINE (D15). Written only by
// the sync runner after a successful non-interactive token acquisition.
const key = (o) => `luanda:v1:auth:${encodeURIComponent(o.tenantId)}:${encodeURIComponent(o.ownerId)}`;

export const recordAuth = (owner, storage = globalThis.localStorage, now = () => new Date().toISOString()) => {
  try { storage.setItem(key(owner), now()); } catch { /* storage full: policy then treats the session as old */ }
};

export const getLastAuth = (owner, storage = globalThis.localStorage) => {
  try { return storage.getItem(key(owner)); } catch { return null; }
};
