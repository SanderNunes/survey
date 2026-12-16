import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import pt from '@/i18n/pt.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';

const flat = (o, p = '') =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]));

describe('luanda i18n', () => {
  it('pt, en and fr define the same luanda keys', () => {
    const keys = flat(pt.luanda).sort();
    expect(keys.length).toBeGreaterThan(30);
    expect(flat(en.luanda).sort()).toEqual(keys);
    expect(flat(fr.luanda).sort()).toEqual(keys);
  });

  it('survey chrome is Portuguese in every language (survey must be in Portuguese)', () => {
    // Admin-facing text (`luanda.admin`, `luanda.quality`) is translated for real; the interview chrome is not.
    const chrome = ({ admin, quality, ...rest }) => rest; // eslint-disable-line no-unused-vars
    expect(chrome(en.luanda)).toEqual(chrome(pt.luanda));
    expect(chrome(fr.luanda)).toEqual(chrome(pt.luanda));
  });

  it('every error code the engine can emit has a message', () => {
    const src = readFileSync(new URL('./engine/validateResponses.js', import.meta.url), 'utf8');
    const codes = [...src.matchAll(/code: '([a-z_]+)'/g)].map((m) => m[1]);
    expect(codes.length).toBeGreaterThan(8);
    for (const code of new Set(codes)) expect(pt.luanda.errors[code], code).toBeTruthy();
  });
});
