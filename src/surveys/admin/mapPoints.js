// Pure map data for the admin "Mapa" view. Retail interviews with a captured GPS fix only.
// Deliberately carries no phone number, no free text and no answers beyond what the card shows.
import { enrich } from './filters.js';
import { GPS_THRESHOLDS } from '@/config/luandaRetailSurvey';

const answerOf = (rec, id) => rec.envelope?.answers?.find((a) => a.id === id);

/** @returns {{points: Array, skipped: number, types: Array<{code,label,count}>, byMunicipality: Array}} */
export function buildMapPoints(records) {
  const retail = records.filter((r) => r.survey_type === 'luanda_retail');
  const points = [];
  let skipped = 0;
  for (const rec of retail) {
    const g = answerOf(rec, 'gps')?.answer;
    const lat = Number(g?.latitude);
    const lng = Number(g?.longitude);
    if (g?.status !== 'captured' || !Number.isFinite(lat) || !Number.isFinite(lng)
      || Math.abs(lat) > 90 || Math.abs(lng) > 180) { skipped += 1; continue; }
    const outlet = answerOf(rec, 'outlet_type');
    const code = outlet?.answer?.code ?? 'UNKNOWN';
    points.push({
      survey_id: rec.survey_id,
      lat,
      lng,
      accuracy_m: Number.isFinite(Number(g.accuracy_m)) ? Number(g.accuracy_m) : null,
      lowAccuracy: Number(g.accuracy_m) > GPS_THRESHOLDS.warnUntilM,
      outletType: { code, label: outlet?.answer?.label ?? '–' },
      municipality: enrich(rec).municipality,
      brands: (answerOf(rec, 'branding')?.answer ?? []).map((b) => b.label),
      interviewer: rec.interviewer || rec.owner_id || '',
      completed_at: rec.completed_at,
      record: rec,
    });
  }
  const types = new Map();
  const cross = new Map();
  for (const p of points) {
    const t = types.get(p.outletType.code) ?? { ...p.outletType, count: 0 };
    t.count += 1;
    types.set(p.outletType.code, t);
    const row = cross.get(p.municipality) ?? { municipality: p.municipality, total: 0, byType: {} };
    row.total += 1;
    row.byType[p.outletType.code] = (row.byType[p.outletType.code] ?? 0) + 1;
    cross.set(p.municipality, row);
  }
  return {
    points,
    skipped,
    types: [...types.values()].sort((a, b) => b.count - a.count),
    byMunicipality: [...cross.values()].sort((a, b) => b.total - a.total),
  };
}
