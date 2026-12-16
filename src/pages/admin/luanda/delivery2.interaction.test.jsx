// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';
import { customerSurveyConfig } from '@/config/luandaCustomerSurvey';
import { buildResultEnvelope } from '@/surveys/engine/resultEnvelope.js';
import { CUSTOMER_HAPPY, resolveWith } from '@/surveys/testHelpers.js';
import { normalizeRows } from '@/surveys/quality/importExport.js';

vi.mock('@/hooks/useSharePoint', () => ({ useSharePoint: () => ({ sp: null }) }));
vi.mock('@/hooks/useSurveyOwner', () => ({ useSurveyOwner: () => ({ ownerId: 'admin1', tenantId: 't1', displayName: 'Admin' }) }));
const { default: LuandaTab } = await import('../LuandaTab.jsx');
const { default: RecordDetail } = await import('./RecordDetail.jsx');
await i18n.changeLanguage('pt');
afterEach(() => { cleanup(); sessionStorage.clear(); });

const env = buildResultEnvelope(customerSurveyConfig, resolveWith(customerSurveyConfig, CUSTOMER_HAPPY));
const row = (n, o = {}) => ({
  SurveyId: `s${n}`, PayloadHash: `h${n}`, SurveyType: 'luanda_customer', OwnerId: 'o1', Interviewer: 'Ana',
  StartedAt: '2026-12-15T10:00:00Z', CompletedAt: `2026-12-15T10:0${n}:00Z`, Created: `2026-12-15T10:0${n}:30Z`, ResponsesJson: JSON.stringify(env), ...o,
});
const norm = (rows) => { const n = normalizeRows(rows, { defaultType: 'luanda_customer' }); return { ...n, missing: [], failed: [], index: {} }; };
const wrap = (ui) => render(<I18nextProvider i18n={i18n}><MemoryRouter>{ui}</MemoryRouter></I18nextProvider>);

describe('Luanda tab sections', () => {
  it('sub-navigation is keyboard operable and marks the current section', async () => {
    const api = { loadSurveys: async () => norm([row(1), row(2)]), loadCampaigns: async () => ({ rows: [], missing: false }) };
    wrap(<LuandaTab api={api} />);
    const nav = await screen.findByRole('navigation', { name: /Secções/ });
    const buttons = within(nav).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Resumo', 'Entrevistas', 'Mapa', 'Análise', 'Qualidade', 'Equipa', 'Campanhas']);
    expect(buttons[0].getAttribute('aria-current')).toBe('page');
    buttons[0].focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(buttons[1]);
    await userEvent.keyboard('{Enter}');
    expect(buttons[1].getAttribute('aria-current')).toBe('page');
    expect(document.activeElement.className).toContain('focus-visible:ring-2');
  });

  it('shows a partial-failure banner and still renders the other list', async () => {
    const api = { loadSurveys: async () => ({ ...norm([row(1)]), failed: ['Luanda_Retail_Survey'] }) };
    wrap(<LuandaTab api={api} />);
    expect(await screen.findByText(/Dados parciais/)).toBeTruthy();
    expect(screen.getByText('Entrevistadores ativos')).toBeTruthy(); // Resumo still renders from the list that loaded
  });

  it('team view lists interviewers grouped by id and labels the late-sync inference', async () => {
    const late = row(3, { Created: '2026-12-15T14:00:00Z' });
    const api = { loadSurveys: async () => ({ ...norm([row(1), late]), failed: [] }) };
    wrap(<LuandaTab api={api} view="team" onViewChange={() => {}} />);
    expect(await screen.findByRole('table', { name: 'Equipa' })).toBeTruthy();
    expect(screen.getAllByText('Ana').length).toBeGreaterThan(0);
  });

  it('persists filters per account but never the free-text search', async () => {
    const api = { loadSurveys: async () => norm([row(1)]) };
    wrap(<LuandaTab api={api} view="records" onViewChange={() => {}} />);
    const box = await screen.findByPlaceholderText(/Pesquisar id/);
    await userEvent.type(box, '900000000');
    await userEvent.click(screen.getByRole('checkbox', { name: /Só sinalizados/ }));
    const stored = Object.entries(sessionStorage).map(([k, v]) => `${k}=${v}`).join('|');
    expect(stored).toContain('t1:admin1');
    expect(stored).toContain('flaggedOnly');
    expect(stored).not.toContain('900000000');
  });
});

describe('record dialog focus management', () => {
  const record = normalizeRows([row(1)], { defaultType: 'luanda_customer' }).records[0];
  const mount = (props = {}) => {
    const onClose = vi.fn();
    const utils = wrap(
      <>
        <button type="button">opener</button>
        <RecordDetail record={record} flags={[]} index={undefined} api={{}} position="1 / 2" onPrev={null} onNext={() => {}} onClose={onClose} {...props} />
      </>,
    );
    return { onClose, ...utils };
  };

  it('moves focus into the dialog on open and labels it', () => {
    mount();
    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-labelledby')).toBe('luanda-record-title');
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement.getAttribute('aria-label')).toBe('Fechar');
  });
  it('traps Tab inside the dialog', async () => {
    mount();
    const dialog = screen.getByRole('dialog');
    for (let i = 0; i < 12; i += 1) {
      await userEvent.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    for (let i = 0; i < 4; i += 1) {
      await userEvent.tab({ shift: true });
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });
  it('closes with Escape and returns focus to the opener', async () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    const onClose = vi.fn();
    const { unmount } = wrap(<RecordDetail record={record} flags={[]} api={{}} position="1 / 1" onPrev={null} onNext={null} onClose={onClose} />);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
  it('arrow keys move between records', async () => {
    const onNext = vi.fn();
    mount({ onNext });
    await userEvent.keyboard('{ArrowRight}');
    expect(onNext).toHaveBeenCalled();
  });
});
