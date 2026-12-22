import { describe, expect, it } from 'vitest';
import { computeFlags, summarizeByInterviewer } from './indicators.js';
import { THRESHOLDS } from './thresholds.js';

const T0 = Date.parse('2026-12-15T09:00:00Z');
const at = (min) => new Date(T0 + min * 60_000).toISOString();
const rec = (id, start, end, { gps, captured, owner = 'o1', phone, type = 'luanda_retail' } = {}) => {
  const answers = [];
  if (gps) {
    answers.push({ id: 'gps', answer: {
      status: 'captured', latitude: gps[0], longitude: gps[1], accuracy_m: gps[2] ?? 10,
      captured_at: captured === undefined ? at(start) : captured,
    } });
  }
  if (phone) answers.push({ id: 'seller_phone', answer: phone });
  return { survey_id: id, survey_type: type, owner_id: owner, started_at: at(start), completed_at: at(end), envelope: { answers } };
};
const HERE = [-8.84, 13.29];
const FAR = [-9.84, 13.29]; // ~111 km away
const flag = (flags, id, code) => flags.get(id).find((f) => f.code === code);

describe('impossible travel', () => {
  it('skips over an interview without GPS', () => {
    const f = computeFlags([
      rec('a', 0, 5, { gps: HERE }), rec('c', 6, 8, { type: 'luanda_customer' }), rec('b', 10, 15, { gps: FAR }),
    ]);
    const x = flag(f, 'b', 'impossible_travel');
    expect(x.related).toEqual(['a']);
    expect(x.evidence).toMatchObject({ elapsedS: 600, thresholdKmh: THRESHOLDS.maxSpeedKmh, timingSource: 'gps_captured_at' });
    expect(x.evidence.distanceM).toBeGreaterThan(110_000);
  });
  it('uses GPS capture time, not the finish time', () => {
    // finished a day apart in order, but the two fixes were taken 2 minutes apart
    const f = computeFlags([
      rec('a', 0, 1440, { gps: HERE, captured: at(0) }), rec('b', 1500, 1505, { gps: FAR, captured: at(2) }),
    ]);
    expect(flag(f, 'b', 'impossible_travel').evidence.elapsedS).toBe(120);
  });
  it('falls back to interview times for both records when one capture time is malformed', () => {
    const f = computeFlags([
      rec('a', 0, 5, { gps: HERE, captured: 'x' }), rec('b', 10, 15, { gps: FAR, captured: at(600) }),
    ]);
    expect(flag(f, 'b', 'impossible_travel').evidence).toMatchObject({ elapsedS: 300, timingSource: 'interview_times' });
  });
  it('ignores invalid coordinates and poor fixes', () => {
    for (const bad of [[999, 13.29], [null, 13.29], [-9.84, 13.29, 80]]) {
      const f = computeFlags([rec('a', 0, 5, { gps: HERE }), rec('b', 10, 15, { gps: bad })]);
      expect(flag(f, 'b', 'impossible_travel')).toBeUndefined();
    }
  });
  it('identical capture times in two places: flagged without a speed', () => {
    const f = computeFlags([rec('a', 0, 5, { gps: HERE, captured: at(0) }), rec('b', 10, 15, { gps: FAR, captured: at(0) })]);
    expect(flag(f, 'b', 'impossible_travel').evidence.speedKmh).toBeNull();
  });
  it('never compares different interviewers', () => {
    const f = computeFlags([rec('a', 0, 5, { gps: HERE }), rec('b', 1, 6, { gps: FAR, owner: 'o2' })]);
    expect(f.get('b').map((x) => x.code)).not.toEqual(expect.arrayContaining(['impossible_travel']));
    expect(flag(f, 'b', 'overlapping_interviews')).toBeUndefined();
  });
});

describe('overlap', () => {
  it('finds non-adjacent and multiple overlaps', () => {
    const f = computeFlags([rec('a', 0, 50), rec('b', 10, 20), rec('c', 15, 18), rec('d', 30, 40)]);
    expect(flag(f, 'c', 'overlapping_interviews').related).toEqual(['a', 'b']);
    expect(flag(f, 'd', 'overlapping_interviews').related).toEqual(['a']);
  });
  it('touching intervals do not overlap', () => {
    const f = computeFlags([rec('a', 0, 10), rec('b', 10, 20)]);
    expect(flag(f, 'b', 'overlapping_interviews')).toBeUndefined();
  });
  it('an interview of an hour or more is left out', () => {
    const f = computeFlags([rec('a', 0, 60), rec('b', 10, 20), rec('c', 15, 25)]);
    expect(flag(f, 'b', 'overlapping_interviews')).toBeUndefined();
    expect(flag(f, 'c', 'overlapping_interviews').related).toEqual(['b']);
  });
});

describe('invalid times', () => {
  it('a negative duration is a clock problem, not a short interview', () => {
    const a = rec('a', 10, 0, { phone: '923000000' });
    const b = rec('b', 20, 30, { phone: '923000000' });
    const f = computeFlags([a, b]);
    expect(flag(f, 'a', 'invalid_times').evidence).toEqual({ startedAt: a.started_at, completedAt: a.completed_at });
    expect(flag(f, 'a', 'short_duration')).toBeUndefined();
    expect(flag(f, 'a', 'possible_duplicate_phone').related).toEqual(['b']);
    expect(summarizeByInterviewer([a, b], f)[0].medianDurationS).toBe(600);
  });
  it('missing times give no duration or overlap flag', () => {
    const a = { ...rec('a', 0, 10), completed_at: null };
    const f = computeFlags([a, rec('b', 5, 15)]);
    expect(f.get('a').map((x) => x.code)).not.toContain('short_duration');
    expect(flag(f, 'b', 'overlapping_interviews')).toBeUndefined();
  });
});

describe('volume and determinism', () => {
  const list = (n) => Array.from({ length: n }, (_, i) => rec(`r${i}`, i * 6, i * 6 + 3));
  it('8 per hour is allowed, the 9th is flagged with the others as evidence', () => {
    expect([...computeFlags(list(8)).values()].flat().map((x) => x.code)).not.toContain('too_many_per_hour');
    const x = flag(computeFlags(list(9)), 'r8', 'too_many_per_hour');
    expect(x.evidence).toEqual({ count: 9, limit: THRESHOLDS.maxPerHour });
    expect(x.related).toHaveLength(8);
  });
  it('gives the same result whatever the input order', () => {
    const rs = [rec('a', 0, 50, { gps: HERE }), rec('b', 0, 20, { gps: FAR })];
    expect([...computeFlags([...rs].reverse())].sort()).toEqual([...computeFlags(rs)].sort());
  });
});
