import { describe, it, expect } from 'vitest';
import { loadFilters, saveFilters } from './filterStore.js';

const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), dump: () => [...m.entries()] }; };

describe('filterStore', () => {
  it('is isolated per tenant and account', () => {
    const s = mem();
    saveFilters('t1:o1', { municipality: 'Cazenga', flaggedOnly: true }, s);
    expect(loadFilters('t1:o1', s)).toEqual({ municipality: 'Cazenga', flaggedOnly: true });
    expect(loadFilters('t1:o2', s)).toEqual({});
    expect(loadFilters('t2:o1', s)).toEqual({});
  });
  it('never persists free-text search (it can hold phone numbers or answers)', () => {
    const s = mem();
    saveFilters('t:o', { text: '900000000', interviewer: 'o9' }, s);
    expect(JSON.stringify(s.dump())).not.toContain('900000000');
    expect(loadFilters('t:o', s)).toEqual({ interviewer: 'o9' });
  });
  it('survives unavailable or corrupt storage', () => {
    expect(loadFilters('x', { getItem: () => '{bad' })).toEqual({});
    expect(() => saveFilters('x', {}, { setItem: () => { throw new Error('quota'); } })).not.toThrow();
    expect(loadFilters('x', undefined)).toEqual({});
  });
});
