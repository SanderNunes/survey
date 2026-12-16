import { useCallback, useEffect, useState } from 'react';

/**
 * In-memory photo loader for the admin views. Photos are fetched with the admin's own token,
 * at most `concurrency` at a time (SharePoint throttles), and kept only as object URLs in memory:
 * nothing is persisted, and `clear()` revokes everything (called when the Luanda admin closes).
 * Entries still in use (refs > 0) are never evicted.
 */
export function createPhotoLoader({ concurrency = 3, max = 80 } = {}) {
  const entries = new Map(); // key -> {status, url, refs, listeners}
  const queue = [];
  let active = 0;

  const notify = (e) => e.listeners.forEach((f) => f());
  const evict = () => {
    if (entries.size <= max) return;
    for (const [k, e] of entries) {
      if (entries.size <= max) break;
      if (e.refs === 0 && e.status !== 'loading') {
        if (e.url) URL.revokeObjectURL(e.url);
        entries.delete(k);
      }
    }
  };
  const pump = () => {
    while (active < concurrency && queue.length) {
      const job = queue.shift();
      active += 1;
      job().finally(() => { active -= 1; pump(); });
    }
  };
  const ensure = (key) => {
    let e = entries.get(key);
    if (!e) { e = { status: 'idle', url: null, refs: 0, listeners: new Set() }; entries.set(key, e); }
    return e;
  };

  return {
    snapshot(key) {
      const e = entries.get(key);
      return e ? { status: e.status, url: e.url } : { status: 'idle', url: null };
    },
    subscribe(key, fn) {
      const e = ensure(key);
      e.listeners.add(fn);
      e.refs += 1;
      return () => { e.listeners.delete(fn); e.refs -= 1; evict(); };
    },
    /** Starts the download unless it is ready, loading or queued. `force` retries an error. */
    request(key, fetchBlob, force = false) {
      const e = ensure(key);
      if (e.status === 'ready' || e.status === 'loading') return;
      if (e.status === 'error' && !force) return;
      e.status = 'loading';
      notify(e);
      queue.push(async () => {
        try {
          const blob = await fetchBlob();
          e.url = URL.createObjectURL(blob);
          e.status = 'ready';
        } catch {
          e.status = 'error';
        }
        notify(e);
        evict();
      });
      pump();
    },
    clear() {
      for (const e of entries.values()) { if (e.url) URL.revokeObjectURL(e.url); e.url = null; e.status = 'idle'; }
      entries.clear();
      queue.length = 0;
    },
  };
}

export const photoLoader = createPhotoLoader();

export const photoKey = (entry) => (entry && entry.photoName ? `${entry.list}:${entry.id}:${entry.photoName}` : null);

/**
 * @param api    admin api (getPhotoBlob)
 * @param entry  `data.index[surveyId]` ({list, id, photoName, attachmentId})
 * @param enabled false until the photo should load (e.g. scrolled into view)
 * @returns {{status: 'none'|'idle'|'loading'|'ready'|'error', url: string|null, retry: () => void}}
 */
export function usePhoto(api, entry, enabled = true) {
  const key = photoKey(entry);
  const [, bump] = useState(0);
  const fetchBlob = useCallback(
    () => api.getPhotoBlob(entry.list, entry.id, entry.photoName, entry.attachmentId),
    [api, entry],
  );
  useEffect(() => {
    if (!key) return undefined;
    const off = photoLoader.subscribe(key, () => bump((n) => n + 1));
    return off;
  }, [key]);
  useEffect(() => {
    if (key && enabled) photoLoader.request(key, fetchBlob);
  }, [key, enabled, fetchBlob]);
  const retry = useCallback(() => { if (key) photoLoader.request(key, fetchBlob, true); }, [key, fetchBlob]);
  if (!key) return { status: 'none', url: null, retry };
  return { ...photoLoader.snapshot(key), retry };
}
