import { describe, expect, it } from 'vitest';
import { dur, isLongDuration } from './common';

const T0 = Date.parse('2026-12-16T08:00:00Z');
const rec = (s) => ({ started_at: new Date(T0).toISOString(), completed_at: new Date(T0 + s * 1000).toISOString() });

describe('interview duration', () => {
  it.each([
    [59 * 60 + 59, '59:59', false],
    [3600, '1h 00m', true],
    [86400 - 1, '23h 59m', true],
    [86400, '1d 0h', true],
    [61 * 3600 + 34 * 60, '2d 13h', true],
  ])('%i s shows as %s', (s, text, long) => {
    expect(dur(rec(s))).toBe(text);
    expect(isLongDuration(rec(s))).toBe(long);
  });

  it('is unknown when a time is missing', () => {
    expect(dur({ completed_at: new Date(T0).toISOString() })).toBe('–');
    expect(isLongDuration({})).toBe(false);
  });
});
