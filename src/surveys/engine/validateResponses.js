// Validation of the resolved questionnaire. Client-side only: this is a
// usability aid, not a trust boundary (see docs/luanda/adr.md, ADR-1).

import { selectsOther } from './reconcileResponses.js';

const isEmpty = (v) =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

function validateNumber(def, value, errors, id) {
  if (def.integer !== false && !Number.isInteger(value)) {
    errors.push({ id, code: 'not_integer' });
    return;
  }
  if ((def.min !== undefined && value < def.min) || (def.max !== undefined && value > def.max)) {
    errors.push({ id, code: 'out_of_range' });
  }
}

function validateGps(value, config, errors, warnings, id) {
  const ok = (n, lo, hi) => typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi;
  if (value.status === 'captured') {
    const valid =
      ok(value.latitude, -90, 90) &&
      ok(value.longitude, -180, 180) &&
      ok(value.accuracy_m, 0, Infinity) &&
      typeof value.captured_at === 'string' && value.captured_at !== '';
    if (!valid) {
      errors.push({ id, code: 'gps_invalid' });
      return;
    }
    // Accuracy policy (D7 pilot defaults, configurable per campaign).
    const t = config.gpsThresholds;
    if (t) {
      if (value.accuracy_m > t.warnUntilM) errors.push({ id, code: 'gps_low_accuracy' });
      else if (value.accuracy_m > t.acceptM) {
        warnings.push({
          id: `${id}:accuracy`,
          code: 'gps_accuracy_warning',
          message: `A precisão do GPS é moderada (±${Math.round(value.accuracy_m)} m). Se possível, repita a captura.`,
        });
      }
    }
  } else if (value.status === 'exception') {
    if (!config.gpsExceptionsAllowed) errors.push({ id, code: 'gps_exception_not_allowed' });
    else if (typeof value.exception_reason !== 'string' || value.exception_reason.trim() === '') {
      errors.push({ id, code: 'gps_exception_reason_required' });
    }
  } else {
    errors.push({ id, code: 'gps_invalid' });
  }
}

function validatePhoto(value, errors, id) {
  if (typeof value.attachment_id !== 'string' || value.attachment_id === '') {
    errors.push({ id, code: 'photo_missing' });
    return;
  }
  const valid =
    typeof value.mime_type === 'string' && value.mime_type !== '' &&
    typeof value.size_bytes === 'number' && value.size_bytes > 0 &&
    typeof value.sha256 === 'string' && value.sha256 !== '';
  if (!valid) errors.push({ id, code: 'photo_invalid' });
}

function validateGrid(inst, value, errors) {
  for (const f of inst.fields) {
    const v = value?.[f.id];
    const fid = `${inst.instId}.${f.id}`;
    if (v === undefined) {
      if (f.required !== false) errors.push({ id: fid, code: 'required' });
      continue;
    }
    if (f.type === 'NUM') validateNumber(f, v, errors, fid);
  }
}

/**
 * @param {object} config  defined survey
 * @param {Array} instances resolved instances ({instId, def, key, fields})
 * @param {{answers, other}} state normalised state
 * @param {Record<string, any>} live  values for soft checks
 * @param {Function} makeCtx (owner) => context
 */
export function validateResponses(config, instances, state, makeCtx) {
  const errors = [];
  const warnings = [];
  for (const inst of instances) {
    const { def, instId } = inst;
    const value = state.answers[instId];
    const required = def.required !== false;

    if (isEmpty(value)) {
      if (required) errors.push({ id: instId, code: 'required' });
      continue;
    }

    if (selectsOther(def, value) && !state.other[instId]) {
      errors.push({ id: instId, code: 'other_required' });
    }

    switch (def.type) {
      case 'TXT':
        if (def.minLength && value.length < def.minLength) errors.push({ id: instId, code: 'too_short' });
        if (def.maxLength && value.length > def.maxLength) errors.push({ id: instId, code: 'too_long' });
        if (def.pattern && !def.pattern.test(value)) errors.push({ id: instId, code: 'invalid_pattern' });
        break;
      case 'NUM':
        validateNumber(def, value, errors, instId);
        break;
      case 'GRID':
        validateGrid(inst, value, errors);
        break;
      case 'GPS':
        validateGps(value, config, errors, warnings, instId);
        break;
      case 'PHOTO':
        validatePhoto(value, errors, instId);
        break;
      default:
        break;
    }
  }

  // Grids with no visible field or all missing are reported above; an absent
  // grid instance is reported as "required".

  for (const check of config.softChecks || []) {
    const message = check.check(makeCtx(`soft:${check.id}`));
    if (message) warnings.push({ id: check.id, code: check.id, message });
  }
  return { errors, warnings };
}
