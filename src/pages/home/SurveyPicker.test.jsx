import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';
vi.mock('@/hooks/LuandaSyncRunner', () => ({ default: () => null }));
const { default: SurveyPicker } = await import('./SurveyPicker');

await i18n.changeLanguage('pt');
const owner = { ownerId: 'o1', tenantId: 't1', displayName: 'Ana' };
const html = () =>
  renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter><SurveyPicker owner={owner} onPrelaunch={() => {}} /></MemoryRouter>
    </I18nextProvider>,
  );

describe('SurveyPicker', () => {
  it('shows two primary Luanda cards with the right links, in Portuguese', () => {
    const h = html();
    expect(h).toContain('href="/home/survey/customer"');
    expect(h).toContain('href="/home/survey/retail"');
    expect(h).toContain('Inquérito a Clientes');
    expect(h).toContain('Inquérito a Pontos de Venda');
    expect(h).toContain('Iniciar');
  });
  it('keeps pre-launch and quality under "Outros", and greets the interviewer', () => {
    const h = html();
    expect(h.indexOf('Outros')).toBeGreaterThan(h.indexOf('/home/survey/retail'));
    expect(h.indexOf('Pré-lançamento')).toBeGreaterThan(h.indexOf('Outros'));
    expect(h).toContain('href="/home/survey/quality"');
    expect(h).toContain('Olá, Ana');
    expect(h).not.toContain('[object Object]');
  });
});

import { SyncStatusView } from '@/components/SurveyWizard/SyncStatusPanel';

describe('SyncStatusView feedback', () => {
  const render = (run) => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}><SyncStatusView rows={[]} others={0} enabled onSyncNow={() => {}} onExport={() => {}} run={run} /></I18nextProvider>,
  );
  it('shows running, offline, no-runner and last-run states', () => {
    expect(render({ syncing: true })).toContain('A sincronizar…');
    expect(render({ syncing: true })).toContain('disabled');
    expect(render({ notice: 'offline' })).toContain('Sem ligação');
    expect(render({ notice: 'noRunner' })).toContain('não arrancou');
    expect(render({ notice: 'idle', lastRunAt: Date.now() })).toContain('Última tentativa');
  });
});
