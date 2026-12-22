// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';
import { computeFlags, FLAG_CODES, FLAG_MESSAGES } from '@/surveys/quality/indicators';
import LuandaTab from '../LuandaTab';
import QualityDashboard from '../../surveys/luanda/QualityDashboard';
import { flagLabel, maskPhone } from './flagText';

const bytes = vi.hoisted(() => vi.fn(() => new Uint8Array()));
vi.mock('@/surveys/quality/importExport', async (orig) => ({ ...(await orig()), flaggedToWorkbookBytes: bytes }));
vi.mock('@/hooks/useSharePoint', () => ({ useSharePoint: () => ({ sp: null }) }));
vi.mock('@/hooks/useSurveyOwner', () => ({ useSurveyOwner: () => null }));
await i18n.changeLanguage('en');
afterEach(cleanup);

const rec = (id, interviewer, start) => ({
  survey_id: id, survey_type: 'luanda_retail', owner_id: id, interviewer,
  started_at: `2026-12-15T${start}:00:00Z`, completed_at: `2026-12-15T${start}:10:00Z`,
  envelope: { answers: [{ id: 'seller_phone', answer: '923456789' }] },
});
const records = [rec('a', 'Ana', '09'), rec('b', 'Rui', '11')];
const wrap = (el) => <I18nextProvider i18n={i18n}>{el}</I18nextProvider>;

describe('flag evidence', () => {
  it('opens the related interview even when a filter hides it, and follows the language', async () => {
    const api = { loadSurveys: async () => ({ records, unreadable: [], conflicts: [], missing: [], failed: [], index: {} }), getPhotoBlob: vi.fn() };
    render(wrap(<LuandaTab api={api} view="records" onViewChange={() => {}} />));
    await userEvent.type(await screen.findByPlaceholderText(i18n.t('luanda.admin.searchAnswers')), 'Ana');
    expect(screen.queryByText('Rui', { selector: 'td' })).toBeNull(); // Rui is filtered out
    await userEvent.click(screen.getAllByText('Ana', { selector: 'td' })[0]);
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Duplicate phone number');
    expect(dialog.textContent).toContain(maskPhone('923456789'));
    await userEvent.click(screen.getByRole('button', { name: /Related interview: Rui/ }));
    expect(screen.getByRole('button', { name: /Related interview: Ana/ })).toBeTruthy();
    await act(() => i18n.changeLanguage('fr'));
    expect(screen.getByRole('dialog').textContent).toContain('Numéro de téléphone en double');
    await act(() => i18n.changeLanguage('en'));
  });

  it('keeps the Excel export in Portuguese', async () => {
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = () => {};
    render(wrap(<QualityDashboard data={{ records, unreadable: [], conflicts: [] }} flags={computeFlags(records)} sourceName="x" />));
    await userEvent.click(screen.getByRole('button', { name: i18n.t('luanda.quality.exportFlagged') }));
    expect(bytes.mock.calls[0][0][0].Sinalizacoes).toContain(FLAG_MESSAGES.possible_duplicate_phone);
  });

  it('every code has text in each language, and an unknown one falls back', () => {
    for (const lng of ['en', 'pt', 'fr']) {
      for (const c of FLAG_CODES) expect(i18n.exists(`luanda.admin.flags.${c}.label`, { lng }), `${lng} ${c}`).toBe(true);
    }
    expect(flagLabel(i18n.t, { code: 'new_code' })).toBe('new_code');
  });
});
