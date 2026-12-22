// Which interviews the admin "delete under 3 min" button removes. A record with a
// missing or negative duration is never picked: unknown is not short.
export const SHORT_LIMIT_S = 180;

export function shortInterviews(records) {
  return records.filter((r) => {
    const s = (Date.parse(r.completed_at) - Date.parse(r.started_at)) / 1000;
    return Number.isFinite(s) && s >= 0 && s < SHORT_LIMIT_S;
  });
}
