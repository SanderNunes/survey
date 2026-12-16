// Per-interviewer facts for the admin "Equipa" view. Pure. Descriptive only: flags are prompts
// for a person to look, never proof of misconduct.
import { localDay } from './filters.js';

const dayNumber = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86400000;
const round1 = (n) => Math.round(n * 10) / 10;

const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * @param records interviews to describe (possibly filtered)
 * @param flagsById flags computed on the COMPLETE dataset
 * @returns rows grouped by stable owner_id (never by display name)
 */
export function fieldTeamRows(records, flagsById, now = new Date()) {
  const today = localDay(now.toISOString());
  const by = new Map();
  for (const r of records) {
    const key = r.owner_id || r.interviewer || 'unknown';
    const cur = by.get(key) ?? { owner_id: key, name: '', interviews: 0, today: 0, days: new Set(), flagged: 0, durations: [], last: null, late: 0 };
    if (r.interviewer && (!cur.last || r.completed_at >= cur.last)) cur.name = r.interviewer;
    cur.interviews += 1;
    if (localDay(r.completed_at) === today) cur.today += 1;
    cur.days.add(localDay(r.completed_at));
    if ((flagsById.get(r.survey_id) ?? []).length > 0) cur.flagged += 1; // unique interviews, not flag count
    const d = (Date.parse(r.completed_at) - Date.parse(r.started_at)) / 1000;
    if (Number.isFinite(d) && d >= 0) cur.durations.push(d);
    if (!cur.last || r.completed_at > cur.last) cur.last = r.completed_at;
    by.set(key, cur);
  }
  return [...by.values()].map((c) => ({
    owner_id: c.owner_id,
    name: c.name || c.owner_id,
    interviews: c.interviews,
    today: c.today,
    activeDays: c.days.size,
    // Two honest averages: only days worked, and every calendar day from first to last interview.
    avgPerActiveDay: c.days.size ? round1(c.interviews / c.days.size) : null,
    avgPerCalendarDay: c.days.size ? round1(c.interviews / (dayNumber([...c.days].sort().at(-1)) - dayNumber([...c.days].sort()[0]) + 1)) : null,
    flaggedInterviews: c.flagged,
    flaggedPct: c.interviews ? Math.round((c.flagged / c.interviews) * 100) : null,
    medianDurationS: median(c.durations), // null = unknown, not zero
    lastInterviewAt: c.last,
  })).sort((a, b) => b.interviews - a.interviews || a.name.localeCompare(b.name));
}
