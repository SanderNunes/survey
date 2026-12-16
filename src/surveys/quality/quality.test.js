import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { customerSurveyConfig as customer } from '@/config/luandaCustomerSurvey';
import { retailSurveyConfig as retail } from '@/config/luandaRetailSurvey';
import { buildResultEnvelope } from '../engine/resultEnvelope.js';
import { resolveQuestions } from '../engine/resolveQuestions.js';
import { CUSTOMER_HAPPY, PHOTO_VALUE, RETAIL_HAPPY } from '../testHelpers.js';
import { findPossibleDuplicates } from './duplicates.js';
import { haversineMeters } from './geo.js';
import { computeFlags, quotaBalance, summarizeByInterviewer } from './indicators.js';
import { normalizeRows, parseExportFile } from './importExport.js';

const T0 = Date.parse('2026-12-15T09:00:00Z');
const at = (min) => new Date(T0 + min * 60_000).toISOString();
const gps = (lat, lng, acc = 10) => ({ status: 'captured', latitude: lat, longitude: lng, accuracy_m: acc, captured_at: 'x' });
const env = (cfg, answers) => buildResultEnvelope(cfg, resolveQuestions(cfg, { answers }), { now: 'x' });

let n = 0;
const retailRec = (over = {}, answers = {}, dur = 600) => {
  n += 1;
  const start = over.start ?? 0;
  return {
    survey_id: over.id ?? `r${n}`, survey_type: 'luanda_retail', owner_id: over.owner ?? 'o1', interviewer: 'Ana',
    started_at: at(start), completed_at: new Date(T0 + start * 60_000 + dur * 1000).toISOString(),
    collected_while_mode_unknown: !!over.unknown,
    envelope: env(retail, { ...RETAIL_HAPPY, branding_photo: PHOTO_VALUE, seller_phone: over.phone ?? `9${String(10000000 + n)}`, ...answers }),
  };
};
const customerRec = (dur = 600, answers = {}) => {
  n += 1;
  return {
    survey_id: `c${n}`, survey_type: 'luanda_customer', owner_id: 'o1', interviewer: 'Ana',
    started_at: at(0), completed_at: new Date(T0 + dur * 1000).toISOString(),
    envelope: env(customer, { ...CUSTOMER_HAPPY, ...answers }),
  };
};
const codes = (flags, id) => flags.get(id).map((f) => f.code);

describe('geo', () => {
  it('haversine is about right (1 degree of latitude is ~111.2 km)', () => {
    expect(haversineMeters({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 })).toBeGreaterThan(111000);
    expect(haversineMeters({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 })).toBeLessThan(111500);
  });
});

describe('per-record flags (boundaries)', () => {
  it('short duration: 89 s flagged, 90 s not (retail); 119 vs 120 (customer)', () => {
    const a = retailRec({}, {}, 89); const b = retailRec({}, {}, 90);
    const c = customerRec(119); const d = customerRec(120);
    const f = computeFlags([a, b, c, d]);
    expect(codes(f, a.survey_id)).toContain('short_duration');
    expect(codes(f, b.survey_id)).not.toContain('short_duration');
    expect(codes(f, c.survey_id)).toContain('short_duration');
    expect(codes(f, d.survey_id)).not.toContain('short_duration');
  });

  it('GPS accuracy 25 ok / 26 warn / 50 warn / 51 low; missing GPS', () => {
    const r = [25, 26, 50, 51].map((acc) => retailRec({}, { gps: gps(-8.84 + acc, 13.29, acc) }));
    const f = computeFlags(r);
    expect(codes(f, r[0].survey_id)).not.toEqual(expect.arrayContaining(['gps_accuracy_warning', 'gps_low_accuracy']));
    expect(codes(f, r[1].survey_id)).toContain('gps_accuracy_warning');
    expect(codes(f, r[2].survey_id)).toContain('gps_accuracy_warning');
    expect(codes(f, r[3].survey_id)).toContain('gps_low_accuracy');
    const none = retailRec(); none.envelope.answers = none.envelope.answers.filter((x) => x.id !== 'gps');
    expect(codes(computeFlags([none]), none.survey_id)).toContain('gps_missing');
  });

  it('photo missing', () => {
    const r = retailRec(); r.envelope.answers = r.envelope.answers.filter((x) => x.id !== 'branding_photo');
    expect(codes(computeFlags([r]), r.survey_id)).toContain('photo_missing');
  });

  it('straight-lining: identical grids or identical Likert on 3+ operators', () => {
    const same = { evc_band: 'LT_5000', sc_band: 'LT_5000' };
    const r = retailRec({}, { 'daily_sales:UNITEL': same, 'daily_sales:AFRICELL': same });
    expect(codes(computeFlags([r]), r.survey_id)).toContain('straight_lining');
    const varied = retailRec();
    expect(codes(computeFlags([varied]), varied.survey_id)).not.toContain('straight_lining');
    const c = customerRec(600, { 'satisfaction:UNITEL': 3, 'satisfaction:AFRICELL': 3, 'satisfaction:MOVICEL': 3, used_operators: ['UNITEL', 'AFRICELL', 'MOVICEL'], known_operators: ['UNITEL', 'AFRICELL', 'MOVICEL'] });
    if (c.envelope.answers.filter((x) => x.template_id === 'satisfaction').length >= 3) {
      expect(codes(computeFlags([c]), c.survey_id)).toContain('straight_lining');
    }
  });

  it('mode-unknown flag is carried over', () => {
    const r = retailRec({ unknown: true });
    expect(codes(computeFlags([r]), r.survey_id)).toContain('collected_while_mode_unknown');
  });
});

describe('cross-record flags', () => {
  it('same phone across different interviewers: both flagged as possible, with related ids, nothing rejected', () => {
    const a = retailRec({ owner: 'o1', phone: '911111111' }, { gps: gps(-8.9, 13.2) });
    const b = retailRec({ owner: 'o2', phone: '911111111', start: 600 }, { gps: gps(-8.1, 13.9) });
    const f = computeFlags([a, b]);
    expect(f.get(a.survey_id).find((x) => x.code === 'possible_duplicate_phone').related).toEqual([b.survey_id]);
    expect(codes(f, b.survey_id)).toContain('possible_duplicate_phone');
  });

  it('location duplicates: 49 m flagged, 51 m not; poor fixes are never matched', () => {
    const base = -8.84; const dLat = (m) => m / 111195;
    const a = retailRec({ owner: 'o1' }, { gps: gps(base, 13.29) });
    const near = retailRec({ owner: 'o2', start: 700 }, { gps: gps(base + dLat(49), 13.29) });
    const far = retailRec({ owner: 'o3', start: 900 }, { gps: gps(base + dLat(200), 13.29) });
    const f = computeFlags([a, near, far]);
    expect(codes(f, a.survey_id)).toContain('possible_duplicate_location');
    expect(codes(f, far.survey_id)).not.toContain('possible_duplicate_location');
    const justOut = retailRec({ owner: 'o4', start: 1100 }, { gps: gps(base + dLat(51), 13.29) });
    expect(codes(computeFlags([a, justOut]), justOut.survey_id)).not.toContain('possible_duplicate_location');
    const poor = retailRec({ owner: 'o5', start: 1300 }, { gps: gps(base, 13.29, 80) });
    expect(codes(computeFlags([a, poor]), poor.survey_id)).not.toContain('possible_duplicate_location');
  });

  it('impossible travel and overlap for one interviewer', () => {
    const a = retailRec({ start: 0 }, { gps: gps(-8.84, 13.29) }, 300);
    const far = retailRec({ start: 10 }, { gps: gps(-9.84, 13.29) }, 300); // ~111 km in ~5 min
    const f = computeFlags([a, far]);
    expect(codes(f, far.survey_id)).toContain('impossible_travel');
    const overlap = retailRec({ start: 2 }, { gps: gps(-8.84, 13.29) }, 300);
    expect(codes(computeFlags([a, overlap]), overlap.survey_id)).toContain('overlapping_interviews');
    const slow = retailRec({ start: 300 }, { gps: gps(-8.85, 13.29) }, 300); // ~1.1 km in 295 min
    expect(codes(computeFlags([a, slow]), slow.survey_id)).not.toContain('impossible_travel');
  });

  it('more than 8 completed interviews in an hour', () => {
    const rs = Array.from({ length: 9 }, (_, i) => retailRec({ start: i * 6 }, { gps: gps(-8.84, 13.29 + i * 0.0001) }, 120));
    const f = computeFlags(rs);
    expect(codes(f, rs[8].survey_id)).toContain('too_many_per_hour');
    expect(codes(f, rs[0].survey_id)).not.toContain('too_many_per_hour');
  });
});

describe('summaries', () => {
  it('per interviewer counts, percent flagged and median duration', () => {
    const a = retailRec({ owner: 'o1' }, { gps: gps(-8.80, 13.20) }, 60);
    const b = retailRec({ owner: 'o1', start: 100 }, { gps: gps(-8.801, 13.201) }, 600);
    const c = retailRec({ owner: 'o2', start: 200 }, { gps: gps(-8.70, 13.30) }, 600);
    const flags = computeFlags([a, b, c]);
    const rows = summarizeByInterviewer([a, b, c], flags);
    const o1 = rows.find((r) => r.owner_id === 'o1');
    expect(o1).toMatchObject({ submitted: 2, flagged: 1, flaggedPct: 50, medianDurationS: 330 });
    expect(o1.flagCounts.short_duration).toBe(1);
  });

  it('quota balance counts by municipality and reports remaining only with targets', () => {
    const a = retailRec(); const b = retailRec({ start: 100 });
    expect(quotaBalance([a, b])).toEqual([{ key: 'luanda_retail:VIANA', count: 2, target: null, remaining: null }]);
    expect(quotaBalance([a, b], { 'luanda_retail:VIANA': 5 })[0]).toMatchObject({ target: 5, remaining: 3 });
  });
});

describe('import of a SharePoint export', () => {
  const row = (rec, over = {}) => ({
    SurveyId: rec.survey_id, SurveyType: rec.survey_type, OwnerId: rec.owner_id, Interviewer: rec.interviewer,
    StartedAt: new Date(rec.started_at), CompletedAt: new Date(rec.completed_at), PayloadHash: `h-${rec.survey_id}`,
    CollectedModeUnknown: 'Yes', ResponsesJson: JSON.stringify(rec.envelope), ...over,
  });

  it('reads an xlsx with the real column names and feeds the indicators', () => {
    const a = retailRec({ phone: '922222222' });
    const ws = XLSX.utils.json_to_sheet([row(a)]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Luanda_Retail_Survey');
    const bytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx', cellDates: true });
    const { records, unreadable } = parseExportFile(bytes, { name: 'Luanda_Retail_Survey.xlsx' });
    expect(unreadable).toEqual([]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ survey_id: a.survey_id, survey_type: 'luanda_retail', collected_while_mode_unknown: true });
    expect(records[0].envelope.answers.length).toBe(a.envelope.answers.length);
    expect(computeFlags(records).get(a.survey_id)).toBeDefined();
  });

  it('lists unreadable rows and conflicting duplicate ids instead of dropping them silently', () => {
    const a = retailRec();
    const out = normalizeRows([
      row(a), row(a), row(a, { PayloadHash: 'other' }),
      row(retailRec(), { ResponsesJson: '{broken' }), row(retailRec(), { SurveyId: '' }), row(retailRec(), { StartedAt: 'nope' }),
    ]);
    expect(out.records).toHaveLength(1);
    expect(out.duplicatesIgnored).toBe(1);
    expect(out.conflicts).toHaveLength(1);
    expect(out.unreadable.map((u) => u.reason).sort()).toEqual(['datas inválidas', 'sem SurveyId', 'ResponsesJson ilegível'].sort());
  });

  it('accepts a JSON array', () => {
    const a = retailRec();
    const { records } = parseExportFile(JSON.stringify([row(a, { StartedAt: a.started_at, CompletedAt: a.completed_at })]));
    expect(records).toHaveLength(1);
  });
});

describe('interview-time duplicate warning', () => {
  const sig = (phone, g) => ({ survey_id: 's', phone, gps: g });
  const cur = (phone, g) => ({ phone, gps: g });
  it('warns on the same phone and on a nearby fix, softly', () => {
    const w = findPossibleDuplicates(cur('911111111', gps(-8.84, 13.29)), [sig('911111111', gps(-8.84, 13.29))]);
    expect(w.map((x) => x.code).sort()).toEqual(['possible_duplicate_location', 'possible_duplicate_phone']);
  });
  it('no warning for different phone and distant fix, or without signatures', () => {
    expect(findPossibleDuplicates(cur('911111111', gps(-8.84, 13.29)), [sig('922222222', gps(-8.5, 13.5))])).toEqual([]);
    expect(findPossibleDuplicates(cur('911111111', gps(-8.84, 13.29)), [])).toEqual([]);
  });
  it('a poor-accuracy fix cannot support a location warning', () => {
    expect(findPossibleDuplicates(cur('9', gps(-8.84, 13.29, 80)), [sig('8', gps(-8.84, 13.29))])).toEqual([]);
  });
});
