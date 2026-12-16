import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createLuandaDb } from '../storage/luandaDb.js';
import {
  canonicalJson, decryptBlob, decryptJson, encryptBlob, encryptJson, getOwnerKey,
} from './localCrypto.js';

const A = { ownerId: 'a', tenantId: 't' };
const B = { ownerId: 'b', tenantId: 't' };
let n = 0;
const db = () => createLuandaDb(`crypto-db-${n++}`);

describe('localCrypto', () => {
  it('round-trips JSON and blobs', async () => {
    const d = db();
    const key = await getOwnerKey(d, A);
    expect(await decryptJson(key, await encryptJson(key, { phone: '912345678' }))).toEqual({ phone: '912345678' });
    const blob = await decryptBlob(key, await encryptBlob(key, new Blob(['jpeg'], { type: 'image/jpeg' })));
    expect(blob.size).toBe(4);
    expect(blob.type).toBe('image/jpeg');
  });

  it('keys are non-extractable, per owner and stable across calls', async () => {
    const d = db();
    const k1 = await getOwnerKey(d, A);
    expect(k1.extractable).toBe(false);
    await expect(globalThis.crypto.subtle.exportKey('raw', k1)).rejects.toThrow();
    const k2 = await getOwnerKey(d, A);
    const box = await encryptJson(k1, { x: 1 });
    expect(await decryptJson(k2, box)).toEqual({ x: 1 });
  });

  it('another owner key cannot decrypt', async () => {
    const d = db();
    const box = await encryptJson(await getOwnerKey(d, A), { secret: 1 });
    await expect(decryptJson(await getOwnerKey(d, B), box)).rejects.toThrow();
  });

  it('uses a fresh IV per record and detects tampering', async () => {
    const d = db();
    const key = await getOwnerKey(d, A);
    const a = await encryptJson(key, { x: 1 });
    const b = await encryptJson(key, { x: 1 });
    expect([...a.iv]).not.toEqual([...b.iv]);
    const bytes = new Uint8Array(a.data);
    bytes[0] ^= 1;
    await expect(decryptJson(key, { iv: a.iv, data: bytes.buffer })).rejects.toThrow();
  });

  it('canonicalJson is key-order independent', () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe(canonicalJson({ a: [2, { c: 2, d: 1 }], b: 1 }));
  });
});
