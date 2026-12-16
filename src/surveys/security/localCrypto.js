// Local protection of queued interviews and photos (ADR 4.6, decision D16).
//
// AES-GCM with a per-owner NON-EXTRACTABLE CryptoKey kept in IndexedDB.
// What it gives: protects against casual inspection and copies of the
// database file. What it does NOT give: protection from malicious code on this
// origin, or from someone using the unlocked device and browser profile, since
// the key lives on the same device. Device lock, disk encryption/MDM and
// separate browser profiles remain required compensating controls.

const ALGO = 'AES-GCM';
const keyIdOf = (owner) => `${owner.tenantId}:${owner.ownerId}`;
const subtle = () => globalThis.crypto.subtle;

export function isCryptoAvailable() {
  return !!globalThis.crypto?.subtle && !!globalThis.crypto?.getRandomValues;
}

/** Get or create the owner's key. Created once, never exported. */
export async function getOwnerKey(db, owner) {
  const key_id = keyIdOf(owner);
  const existing = await db.keys.get(key_id);
  if (existing?.key) return existing.key;
  const key = await subtle().generateKey({ name: ALGO, length: 256 }, false, ['encrypt', 'decrypt']);
  // If two tabs race, the first stored key wins and both then read it back.
  await db.transaction('rw', db.keys, async () => {
    if (!(await db.keys.get(key_id))) {
      await db.keys.put({ key_id, key, created_at: new Date().toISOString() });
    }
  });
  return (await db.keys.get(key_id)).key;
}

const newIv = () => globalThis.crypto.getRandomValues(new Uint8Array(12));

/** @returns {Promise<{iv: Uint8Array, data: ArrayBuffer}>} */
export async function encryptBytes(key, bytes) {
  const iv = newIv();
  const data = await subtle().encrypt({ name: ALGO, iv }, key, bytes);
  return { iv, data };
}

export async function decryptBytes(key, { iv, data }) {
  return subtle().decrypt({ name: ALGO, iv }, key, data);
}

export async function encryptJson(key, value) {
  return encryptBytes(key, new TextEncoder().encode(JSON.stringify(value)));
}

export async function decryptJson(key, box) {
  return JSON.parse(new TextDecoder().decode(await decryptBytes(key, box)));
}

export async function encryptBlob(key, blob) {
  return { ...(await encryptBytes(key, await blob.arrayBuffer())), mime_type: blob.type };
}

export async function decryptBlob(key, box) {
  return new Blob([await decryptBytes(key, box)], { type: box.mime_type });
}

/** Deterministic JSON (sorted keys) so the payload hash is stable. */
export function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).filter((k) => value[k] !== undefined).sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export async function sha256OfText(text) {
  const d = await subtle().digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
