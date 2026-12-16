// Per-question answer distributions and simple summaries for the admin panel. Pure.
import { describeEnvelope } from './answerLabels.js';
import { localDay, shiftDay } from './filters.js';

/** Question instances actually answered in these records. */
export function questionCatalog(records) {
  const map = new Map();
  for (const r of records) {
    for (const row of describeEnvelope(r.envelope)) {
      if (row.type === 'GPS' || row.type === 'PHOTO' || !row.id) continue;
      const key = `${r.survey_type}|${row.id}`;
      const cur = map.get(key) ?? { key, survey_type: r.survey_type, id: row.id, type: row.type, section: row.section, number: row.number, label: row.question, count: 0 };
      cur.count += 1;
      map.set(key, cur);
    }
  }
  return [...map.values()].sort((a, b) => a.survey_type.localeCompare(b.survey_type) || (a.number ?? 99) - (b.number ?? 99) || a.id.localeCompare(b.id));
}

const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);

function bars(counter, total) {
  return [...counter.values()]
    .map((v) => ({ label: v.label, count: v.count, pct: pct(v.count, total), surveyIds: v.ids }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
function add(counter, key, label, id) {
  const cur = counter.get(key) ?? { label, count: 0, ids: [] };
  cur.count += 1;
  cur.ids.push(id);
  counter.set(key, cur);
}
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** @returns {{type, total, rows?, stats?, texts?, fields?}} for one question key from questionCatalog. */
export function distribution(records, question) {
  const answers = [];
  for (const r of records) {
    if (r.survey_type !== question.survey_type) continue;
    const a = r.envelope?.answers?.find((x) => x.id === question.id);
    if (a) answers.push({ id: r.survey_id, a, at: r.completed_at });
  }
  const total = answers.length;
  const t = question.type;
  if (t === 'SC' || t === 'LIK') {
    const c = new Map();
    for (const { id, a } of answers) add(c, String(a.answer?.code), a.answer?.label ?? String(a.answer?.code), id);
    return { type: t, total, rows: bars(c, total) };
  }
  if (t === 'MC') {
    const c = new Map();
    for (const { id, a } of answers) for (const o of a.answer ?? []) add(c, String(o.code), o.label, id);
    return { type: t, total, rows: bars(c, total) };
  }
  if (t === 'NUM') {
    const nums = answers.map((x) => Number(x.a.answer)).filter(Number.isFinite);
    return { type: t, total, values: nums, stats: nums.length ? { min: Math.min(...nums), median: median(nums), max: Math.max(...nums), mean: Math.round((nums.reduce((s, n) => s + n, 0) / nums.length) * 10) / 10 } : null };
  }
  if (t === 'GRID') {
    const fields = new Map();
    for (const { id, a } of answers) {
      for (const [fid, cell] of Object.entries(a.answer ?? {})) {
        const f = fields.get(fid) ?? { id: fid, counter: new Map(), nums: [], n: 0 };
        f.n += 1;
        if (cell && typeof cell === 'object') add(f.counter, String(cell.code), cell.label, id);
        else if (Number.isFinite(Number(cell))) f.nums.push(Number(cell));
        fields.set(fid, f);
      }
    }
    return {
      type: t, total,
      fields: [...fields.values()].map((f) => ({
        id: f.id, n: f.n,
        rows: bars(f.counter, f.n),
        stats: f.nums.length ? { min: Math.min(...f.nums), median: median(f.nums), max: Math.max(...f.nums) } : null,
      })),
    };
  }
  // TXT and anything else: most recent texts.
  return {
    type: t, total,
    texts: answers.sort((x, y) => y.at.localeCompare(x.at)).slice(0, 50).map((x) => ({ surveyId: x.id, text: String(x.a.answer ?? '') })),
  };
}

export function perDay(records, days = 14, now = new Date()) {
  const out = [];
  const today = localDay(now.toISOString());
  for (let i = days - 1; i >= 0; i -= 1) out.push({ day: shiftDay(today, -i), count: 0 });
  const idx = new Map(out.map((o) => [o.day, o]));
  for (const r of records) { const o = idx.get(localDay(r.completed_at)); if (o) o.count += 1; }
  return out;
}
