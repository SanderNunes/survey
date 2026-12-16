import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

describe('sync flags', () => {
  it('are off by default (even when a local .env turns them on)', async () => {
    vi.resetModules();
    for (const k of ['VITE_LUANDA_SURVEYS_ENABLED', 'VITE_LUANDA_SYNC_ENABLED', 'VITE_LUANDA_SUPABASE_ENABLED']) vi.stubEnv(k, '');
    const f = await import('../flags.js');
    expect(f.LUANDA_SYNC_ENABLED).toBe(false);
    expect(f.LUANDA_SUPABASE_ENABLED).toBe(false);
    vi.unstubAllEnvs();
  });

  it('the sync runner is only mounted behind the flag, and Supabase never gets a client from the legacy module', () => {
    const page = readFileSync('src/pages/surveys/luanda/LuandaSurveyPage.jsx', 'utf8');
    expect(page).toMatch(/LUANDA_SYNC_ENABLED && owner && <LuandaSyncRunner/);
    const picker = readFileSync('src/pages/home/SurveyPicker.jsx', 'utf8');
    expect(picker).toMatch(/LUANDA_SYNC_ENABLED && <LuandaSyncRunner/);
    const runner = readFileSync('src/hooks/LuandaSyncRunner.jsx', 'utf8');
    expect(runner).not.toMatch(/services\/supabase\/client/);
    expect(runner).not.toMatch(/acquireTokenPopup/);
    const sb = readFileSync('src/surveys/sync/destinations/supabaseDestination.js', 'utf8');
    expect(sb).not.toMatch(/from '@\/services\/supabase\/client'/);
  });
});
