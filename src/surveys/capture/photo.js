// Branding photo helpers: validation, resizing, re-encoding and hashing.
// Re-encoding through a canvas drops EXIF metadata (including GPS tags).

export const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_INPUT_BYTES = 15 * 1024 * 1024;
export const MAX_EDGE = 1280;
export const JPEG_QUALITY = 0.8;

/** @returns {{ok: true} | {ok: false, error: 'type'|'size'}} */
export function validateImageFile(file) {
  if (!file || !ALLOWED_TYPES.includes(file.type)) return { ok: false, error: 'type' };
  if (file.size > MAX_INPUT_BYTES || file.size === 0) return { ok: false, error: 'size' };
  return { ok: true };
}

/** Scale down so the longest edge is <= maxEdge; never upscale. */
export function computeTargetSize(width, height, maxEdge = MAX_EDGE) {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { width, height };
  const scale = maxEdge / longest;
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export async function sha256Hex(blob) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Decode, resize and re-encode as JPEG. `decode` and `encode` are injectable;
 * defaults use createImageBitmap + canvas (honours EXIF orientation).
 * @returns {Promise<{blob: Blob, width: number, height: number}>}
 */
export async function compressImage(file, {
  decode = (f) => createImageBitmap(f, { imageOrientation: 'from-image' }),
  encode = defaultEncode,
} = {}) {
  const bitmap = await decode(file);
  const { width, height } = computeTargetSize(bitmap.width, bitmap.height);
  const blob = await encode(bitmap, width, height);
  if (typeof bitmap.close === 'function') bitmap.close();
  return { blob, width, height };
}

function defaultEncode(bitmap, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode_failed'))), 'image/jpeg', JPEG_QUALITY);
  });
}

/** Full pipeline used by the UI: validate, compress, hash. */
export async function preparePhoto(file, deps) {
  const check = validateImageFile(file);
  if (!check.ok) return check;
  const { blob } = await compressImage(file, deps);
  const sha256 = await sha256Hex(blob);
  return { ok: true, blob, mime_type: 'image/jpeg', size_bytes: blob.size, sha256 };
}
