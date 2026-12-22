// Quality-indicator thresholds. PILOT DEFAULTS (decision D10): to be calibrated
// on pilot data. Flags are prompts for a supervisor, never automatic rejection.
import { GPS_THRESHOLDS } from '@/config/luandaRetailSurvey';

export const THRESHOLDS = Object.freeze({
  shortSeconds: Object.freeze({ luanda_customer: 120, luanda_retail: 90 }),
  gps: GPS_THRESHOLDS,                 // 25 m accept / 50 m recapture
  duplicateRadiusM: 50,                // D10 proposal
  maxSpeedKmh: 120,                    // between consecutive retail interviews of one interviewer
  minTravelM: 500,                     // ignore GPS jitter below this distance
  // Pilot heuristic: an interview this long is assumed to be a draft finished later and is left
  // out of overlap detection. Nothing records a resume, so a real long interview is left out too.
  longInterviewSeconds: 3600,
  maxPerHour: 8,                       // completed interviews per rolling hour per interviewer
  minOperatorsStraightLining: 3,       // customer Q13
});
