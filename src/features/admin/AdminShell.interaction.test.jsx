// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';

vi.mock('@/pages/admin', () => ({ default: () => <div>LEGACY</div> }));
vi.mock('@/pages/admin/LuandaWorkspace', () => ({ default: ({ view }) => <div>LUANDA:{view}</div> }));
const { default: AdminShell } = await import('./AdminShell.jsx');
await i18n.changeLanguage('pt');
afterEach(cleanup);

function Probe({ onLoc }) {
  const loc = useLocation();
  const nav = useNavigate();
  onLoc({ loc, nav });
  return null;
}
const setup = (url, luandaEnabled = true) => {
  const ref = {};
  render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[url]}>
        <AdminShell luandaEnabled={luandaEnabled} />
        <Probe onLoc={(v) => { ref.cur = v; }} />
      </MemoryRouter>
    </I18nextProvider>,
  );
  return ref;
};

describe('AdminShell interactions', () => {
  it('switches workspace by click, updates aria-current and the URL (only ws/view)', async () => {
    const ref = setup('/home/admin');
    const luanda = screen.getByRole('link', { name: /Luanda Market Survey/ });
    expect(screen.getByRole('link', { name: /Pré-lançamento/ }).getAttribute('aria-current')).toBe('page');
    await userEvent.click(luanda);
    expect(screen.getByText('LUANDA:summary')).toBeTruthy();
    expect(luanda.getAttribute('aria-current')).toBe('page');
    expect(ref.cur.loc.search).toBe('?ws=luanda');
    await userEvent.click(screen.getByRole('link', { name: /Pré-lançamento/ }));
    expect(screen.getByText('LEGACY')).toBeTruthy();
    expect(ref.cur.loc.search).toBe('');
  });

  it('is keyboard operable: Tab reaches the links, Enter activates', async () => {
    setup('/home/admin');
    await userEvent.tab();
    expect(document.activeElement.textContent).toContain('Pré-lançamento');
    await userEvent.tab();
    expect(document.activeElement.textContent).toContain('Luanda Market Survey');
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText('LUANDA:summary')).toBeTruthy();
    expect(document.activeElement.className).toContain('focus-visible:ring-2');
  });

  it('browser back and forward follow the workspace', async () => {
    const ref = setup('/home/admin');
    await userEvent.click(screen.getByRole('link', { name: /Luanda Market Survey/ }));
    expect(screen.getByText('LUANDA:summary')).toBeTruthy();
    await userEvent.click(screen.getByRole('link', { name: /Pré-lançamento/ }));
    ref.cur.nav(-1);
    expect(await screen.findByText('LUANDA:summary')).toBeTruthy();
    ref.cur.nav(1);
    expect(await screen.findByText('LEGACY')).toBeTruthy();
  });

  it('rewrites invalid parameters with replace (no extra history entry) and keeps other params out', async () => {
    const ref = setup('/home/admin?ws=bogus&phone=900000000');
    expect(await screen.findByText('LEGACY')).toBeTruthy();
    expect(ref.cur.loc.search).toBe('');
    ref.cur.nav(-1); // nothing before the rewritten entry
    expect(ref.cur.loc.pathname).toBe('/home/admin');
  });

  it('direct link to a view; invalid view falls back; flag off hides the selector', async () => {
    expect(setup('/home/admin?ws=luanda&view=records') && screen.getByText('LUANDA:records')).toBeTruthy();
    cleanup();
    const ref = setup('/home/admin?ws=luanda&view=nope');
    expect(await screen.findByText('LUANDA:summary')).toBeTruthy();
    expect(ref.cur.loc.search).toBe('?ws=luanda');
    cleanup();
    setup('/home/admin?ws=luanda', false);
    expect(screen.getByText('LEGACY')).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});
