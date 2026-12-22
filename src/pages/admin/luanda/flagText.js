// Screen text for quality flags. The engine stays language-free; a missing key
// falls back to the Portuguese FLAG_MESSAGES used by the Excel export.
import { FLAG_MESSAGES } from '@/surveys/quality/indicators';
import { THRESHOLDS } from '@/surveys/quality/thresholds';

const base = (code) => `luanda.admin.flags.${code}`;
const num = (v, lang) => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(v);
/** Keeps the first digit and the last three. */
export const maskPhone = (p) => String(p).replace(/^(.)(.*)(.{3})$/, (_, a, mid, z) => `${a}${'•'.repeat(mid.length)}${z}`);

export const flagLabel = (t, flag) => t(`${base(flag.code)}.label`, { defaultValue: FLAG_MESSAGES[flag.code] ?? flag.code });

/** The rule behind a flag, with the threshold that applied. */
export function flagRule(t, flag, lang) {
  const e = flag.evidence ?? {};
  const short = e.thresholdS ?? '–';
  const threshold = {
    short_duration: short,
    gps_low_accuracy: e.thresholdM ?? THRESHOLDS.gps.warnUntilM,
    gps_accuracy_warning: e.thresholdM ?? THRESHOLDS.gps.acceptM,
    impossible_travel: e.thresholdKmh ?? THRESHOLDS.maxSpeedKmh,
  }[flag.code];
  return t(`${base(flag.code)}.rule`, {
    defaultValue: '',
    threshold: typeof threshold === 'number' ? num(threshold, lang) : threshold,
    radius: e.radiusM ?? THRESHOLDS.duplicateRadiusM,
    limit: e.limit ?? THRESHOLDS.maxPerHour,
  });
}

/** One sentence with this interview's values; the raw `detail` when there is no evidence. */
export function flagEvidence(t, flag, lang) {
  const e = flag.evidence;
  if (!e) return flag.detail ?? '';
  const key = `${base(flag.code)}.${flag.code === 'impossible_travel' && e.speedKmh === null ? 'detailNoSpeed' : 'detail'}`;
  const values = {
    invalid_times: {},
    short_duration: { seconds: e.durationS },
    gps_low_accuracy: { accuracy: e.accuracyM },
    gps_accuracy_warning: { accuracy: e.accuracyM },
    possible_duplicate_phone: { phone: maskPhone(e.phone) },
    possible_duplicate_location: { distance: e.distanceM },
    impossible_travel: {
      distance: num(e.distanceM / 1000, lang),
      minutes: num(e.elapsedS / 60, lang),
      speed: e.speedKmh === null ? '' : num(e.speedKmh, lang),
      source: t(`${base(flag.code)}.source_${e.timingSource}`),
    },
    overlapping_interviews: { total: e.count },
    too_many_per_hour: { total: e.count },
  }[flag.code];
  return t(key, { defaultValue: flag.detail ?? '', ...values });
}

/** "Label: evidence" for one-line lists. */
export const flagLine = (t, flag, lang) => [flagLabel(t, flag), flagEvidence(t, flag, lang)].filter(Boolean).join(': ');
