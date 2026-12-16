import { describe, expect, it } from 'vitest';
import pt from './pt.json';
import en from './en.json';
import fr from './fr.json';

const flat = (o, p = '') =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]));

// Namespaces whose text must really be translated (the Luanda interview chrome is Portuguese by design).
const NAMESPACES = ['errorBoundary', 'appBoot', 'login', 'emailMenu', 'auditTab', 'adminPending', 'dashboard'];

describe('i18n parity for UI namespaces', () => {
  it.each(NAMESPACES)('%s has the same keys in en, pt and fr', (ns) => {
    const keys = flat(pt[ns]).sort();
    expect(keys.length).toBeGreaterThan(0);
    expect(flat(en[ns]).sort()).toEqual(keys);
    expect(flat(fr[ns]).sort()).toEqual(keys);
  });
});
