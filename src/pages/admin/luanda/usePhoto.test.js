import { describe, expect, it, vi } from 'vitest';
import { createPhotoLoader } from './usePhoto.js';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('photo loader', () => {
  it('caps concurrent downloads', async () => {
    URL.createObjectURL = vi.fn((b) => `blob:${b.size}`);
    URL.revokeObjectURL = vi.fn();
    const l = createPhotoLoader({ concurrency: 2 });
    let running = 0; let peak = 0; const gates = [];
    const fetcher = () => new Promise((res) => { running += 1; peak = Math.max(peak, running); gates.push(() => { running -= 1; res(new Blob(['x'])); }); });
    ['a', 'b', 'c', 'd'].forEach((k) => { l.subscribe(k, () => {}); l.request(k, fetcher); });
    await tick();
    expect(peak).toBe(2);
    while (gates.length) { gates.shift()(); await tick(); }
    expect(['a', 'b', 'c', 'd'].map((k) => l.snapshot(k).status)).toEqual(['ready', 'ready', 'ready', 'ready']);
  });
  it('retries errors only when forced and revokes on clear', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:1');
    URL.revokeObjectURL = vi.fn();
    const l = createPhotoLoader();
    l.subscribe('k', () => {});
    const f = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(new Blob(['x']));
    l.request('k', f); await tick();
    expect(l.snapshot('k').status).toBe('error');
    l.request('k', f); await tick();
    expect(f).toHaveBeenCalledTimes(1);
    l.request('k', f, true); await tick();
    expect(l.snapshot('k').status).toBe('ready');
    l.clear();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1');
  });
  it('evicts only unreferenced entries beyond the max', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:z');
    URL.revokeObjectURL = vi.fn();
    const l = createPhotoLoader({ max: 1 });
    const off = l.subscribe('a', () => {});
    l.request('a', async () => new Blob(['x'])); await tick();
    const offB = l.subscribe('b', () => {});
    l.request('b', async () => new Blob(['x'])); await tick();
    expect(l.snapshot('a').status).toBe('ready'); // still referenced
    off(); offB();
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });
});
