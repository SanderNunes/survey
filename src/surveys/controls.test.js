// Automated evidence for docs/luanda/controls-evidence.md (static repository checks).
import { execFileSync, execSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const grep = (pattern, paths) => {
  try {
    return execFileSync('grep', ['-rEl', pattern, ...paths.split(' '),
      '--include=*.js', '--include=*.jsx', '--include=*.json', '--include=*.sql', '--include=*.md'])
      .toString().split('\n').filter(Boolean).filter((f) => !f.endsWith('controls.test.js'));
  } catch (err) {
    if (err.status === 1) return []; // grep: no match
    throw err;
  }
};

const LUANDA = 'src/surveys src/pages/surveys/luanda src/hooks/LuandaSyncRunner.jsx src/hooks/useSurveyEngine.js src/components/SurveyWizard';

describe('repository controls', () => {
  it('no Luanda code uses the legacy anonymous Supabase client or mirror', () => {
    expect(grep('from [\'"].*services/supabase/(client|mirror)', LUANDA)).toEqual([]);
  });

  it('no service-role key or secret-like value appears in sources, docs or migrations', () => {
    expect(grep('service_role|SERVICE_ROLE', 'src docs supabase')).toEqual([]);
    expect(grep('eyJhbGciOi[A-Za-z0-9_-]{20,}', 'src docs supabase')).toEqual([]);
    expect(grep('(client_secret|clientSecret)[\'" ]*[:=][\'" ]*[A-Za-z0-9~._-]{20,}', 'src docs')).toEqual([]);
  });

  it('the Luanda feature flags are off unless set at build time', () => {
    const flags = execSync('cat src/surveys/flags.js').toString();
    for (const name of ['LUANDA_SURVEYS_ENABLED', 'LUANDA_SYNC_ENABLED', 'LUANDA_SUPABASE_ENABLED']) {
      expect(flags).toMatch(new RegExp(`${name} = import\\.meta\\.env\\.VITE_${name} === 'true'`));
    }
  });

  it('legacy offline database and the Cabinda form are not modified by Luanda code', () => {
    expect(grep('from [\'"].*(db/offlineDB|pages/surveys/cabinda)', 'src/surveys src/pages/surveys/luanda')).toEqual([]);
  });

  it('the quality page never sends the loaded file anywhere', () => {
    expect(grep('fetch\\(|XMLHttpRequest|sendBeacon|supabase', 'src/pages/surveys/luanda/QualityReview.jsx src/surveys/quality')).toEqual([]);
  });
});
