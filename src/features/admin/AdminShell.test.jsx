import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';

vi.mock('@/pages/admin', () => ({ default: () => <div data-testid="legacy-admin">LEGACY</div> }));
vi.mock('@/pages/admin/LuandaWorkspace', () => ({ default: ({ view }) => <div data-testid="luanda">LUANDA:{view}</div> }));
const { default: AdminShell } = await import('./AdminShell.jsx');
await i18n.changeLanguage('pt');

const render = (url, luandaEnabled) => renderToStaticMarkup(
  <I18nextProvider i18n={i18n}><MemoryRouter initialEntries={[url]}><AdminShell luandaEnabled={luandaEnabled} /></MemoryRouter></I18nextProvider>,
);

describe('AdminShell', () => {
  it('flag off: renders the legacy admin page alone, no selector', () => {
    const h = render('/home/admin', false);
    expect(h).toContain('LEGACY');
    expect(h).not.toContain('<nav');
  });
  it('flag on: selector with visible icon+text labels, pre-launch by default', () => {
    const h = render('/home/admin', true);
    expect(h).toContain('LEGACY');
    expect(h).toContain('Pré-lançamento');
    expect(h).toContain('Luanda Market Survey');
    expect(h).toContain('aria-label="Áreas de inquérito"');
    expect(h).toMatch(/aria-current="page"[^>]*>[^]*Pré-lançamento/);
  });
  it('direct link to a Luanda view', () => {
    const h = render('/home/admin?ws=luanda&view=records', true);
    expect(h).toContain('LUANDA:records');
    expect(h).not.toContain('LEGACY');
  });
  it('invalid parameters and a disabled flag fall back to pre-launch', () => {
    expect(render('/home/admin?ws=bogus', true)).toContain('LEGACY');
    expect(render('/home/admin?ws=luanda', false)).toContain('LEGACY');
  });
  it('neutralises the legacy page min-height inside the shell only', () => {
    expect(render('/home/admin', true)).toContain('[&amp;&gt;div]:min-h-0');
  });
});

describe('AdminShell translations', () => {
  it('selector labels exist in English and French', async () => {
    await i18n.changeLanguage('en');
    expect(render('/home/admin', true)).toContain('Pre-launch');
    await i18n.changeLanguage('fr');
    expect(render('/home/admin', true)).toContain('Pré-lancement');
    await i18n.changeLanguage('pt');
  });
});
