// SharePoint column schema generated FROM the questionnaire configs, so the
// list can never drift from the questions. Definitions only: nothing here
// talks to SharePoint (see provisioning.js, which is guarded).
//
// Canonical, lossless answers always go to `ResponsesJson` ({code,label}
// envelope). The typed columns exist for filtering and reporting in SharePoint.

export const LIST_NAMES = Object.freeze({
  luanda_customer: 'Luanda_Customer_Survey',
  luanda_retail: 'Luanda_Retail_Survey',
});
export const CAMPAIGN_LIST = 'Luanda_Campaigns';
export const MAX_INTERNAL_NAME = 32;

/**
 * Column profiles. `core` (default) = meta columns + GPS + photo reference:
 * small enough to create by hand. Every answer is ALSO stored losslessly in
 * `ResponsesJson`, so nothing is lost by using `core`. `full` adds one typed
 * column per question (use the guarded provisioning helper for that).
 */
export const PROFILES = Object.freeze(['core', 'full']);
export const DEFAULT_PROFILE = import.meta.env?.VITE_LUANDA_SP_PROFILE === 'full' ? 'full' : 'core';

export const META_COLUMNS = Object.freeze([
  // SurveyId is indexed but NOT unique: SharePoint forbids unique columns with own-items-only permissions.
  { name: 'SurveyId', kind: 'text', indexed: true },
  { name: 'PayloadHash', kind: 'text' },
  { name: 'SurveyType', kind: 'text' },
  { name: 'SurveyVersion', kind: 'number' },
  { name: 'SchemaVersion', kind: 'number' },
  { name: 'CampaignId', kind: 'text' },
  { name: 'OwnerId', kind: 'text', indexed: true },
  { name: 'Interviewer', kind: 'text' },
  { name: 'StartedAt', kind: 'datetime' },
  { name: 'CompletedAt', kind: 'datetime' },
  { name: 'DurationSeconds', kind: 'number' },
  { name: 'CollectedModeUnknown', kind: 'boolean' },
  { name: 'ResponsesJson', kind: 'note' },
]);

const pascal = (id) => id.split(/[^a-zA-Z0-9]+/).filter(Boolean).map((p) => p[0].toUpperCase() + p.slice(1)).join('');

/** Internal column base name for a question: Q03DailySales. */
export function baseName(q) {
  const num = q.number === undefined ? 'X' : String(q.number).padStart(2, '0');
  return `Q${num}${pascal(q.id)}`.slice(0, MAX_INTERNAL_NAME - 5); // room for suffixes
}

const isRepeat = (q) => !!q.repeatFor;
const staticOptions = (q) => Array.isArray(q.options) && !q.optionsFn;

/** Typed columns for one question template. */
export function columnsFor(q) {
  if (q.type === 'DERIVED') return [];
  const base = baseName(q);
  const cols = [];
  const withOther = () => { if (q.other) cols.push({ name: `${base}Outro`, kind: 'text', source: q.id, part: 'other' }); };

  switch (q.type) {
    case 'SC':
      if (!isRepeat(q) && staticOptions(q)) {
        cols.push({ name: base, kind: 'choice', choices: q.options.map((o) => o.code), source: q.id, part: 'value' });
      } else cols.push({ name: base, kind: 'note', source: q.id, part: 'value', json: true });
      withOther();
      break;
    case 'MC':
      if (!isRepeat(q) && staticOptions(q)) {
        cols.push({ name: base, kind: 'multichoice', choices: q.options.map((o) => o.code), source: q.id, part: 'value' });
      } else cols.push({ name: base, kind: 'note', source: q.id, part: 'value', json: true });
      withOther();
      break;
    case 'TXT':
      cols.push({ name: base, kind: (q.maxLength ?? 0) > 255 ? 'note' : 'text', source: q.id, part: 'value' });
      break;
    case 'NUM':
    case 'LIK':
      cols.push(isRepeat(q)
        ? { name: base, kind: 'note', source: q.id, part: 'value', json: true }
        : { name: base, kind: 'number', source: q.id, part: 'value' });
      break;
    case 'GRID':
      cols.push({ name: base, kind: 'note', source: q.id, part: 'value', json: true });
      break;
    case 'GPS':
      cols.push(
        { name: `${base}Lat`, kind: 'number', source: q.id, part: 'latitude', core: true },
        { name: `${base}Lng`, kind: 'number', source: q.id, part: 'longitude', core: true },
        { name: `${base}AccM`, kind: 'number', source: q.id, part: 'accuracy_m', core: true },
        { name: `${base}State`, kind: 'text', source: q.id, part: 'status', core: true },
      );
      break;
    case 'PHOTO':
      cols.push(
        { name: `${base}File`, kind: 'text', source: q.id, part: 'attachment_id', core: true },
        { name: `${base}Sha`, kind: 'text', source: q.id, part: 'sha256', core: true },
      );
      break;
    default:
      break;
  }
  return cols;
}

/** Full column set (meta + questions) for a survey config. */
export function buildSchema(config, profile = DEFAULT_PROFILE) {
  const columns = [...META_COLUMNS.map((c) => ({ ...c, meta: true, core: true }))];
  for (const q of config.questions) columns.push(...columnsFor(q));
  const seen = new Set();
  for (const c of columns) {
    if (seen.has(c.name)) throw new Error(`duplicate column "${c.name}" in ${config.type}`);
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(c.name) || c.name.length > MAX_INTERNAL_NAME) {
      throw new Error(`invalid internal name "${c.name}"`);
    }
    seen.add(c.name);
  }
  return {
    listName: LIST_NAMES[config.type],
    profile,
    columns: profile === 'full' ? columns : columns.filter((c) => c.core),
  };
}

export const CAMPAIGN_COLUMNS = Object.freeze([
  { name: 'SurveyType', kind: 'text' },
  { name: 'Mode', kind: 'choice', choices: ['active', 'paused', 'disabled'] },
  { name: 'ValidFrom', kind: 'datetime' },
  { name: 'ValidUntil', kind: 'datetime' },
  { name: 'GpsAcceptM', kind: 'number' },
  { name: 'GpsWarnUntilM', kind: 'number' },
]);
