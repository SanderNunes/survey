// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';
import DeleteShortButton from './DeleteShortButton.jsx';

vi.mock('./download', () => ({ downloadWorkbook: vi.fn(), stamp: () => '2026-12-22' }));
await i18n.changeLanguage('en');

const rec = (id, name) => ({
  survey_id: id, survey_type: 'luanda_customer', interviewer: name, envelope: { answers: [] },
  started_at: '2026-12-20T10:00:00Z', completed_at: '2026-12-20T10:01:05Z',
});

describe('delete under 3 min dialog', () => {
  it('lists the interviews, shows progress and the reason of a failure', async () => {
    let release;
    const api = {
      recycleSurvey: vi.fn()
        .mockImplementationOnce(() => new Promise((ok) => { release = ok; }))
        .mockRejectedValueOnce(Object.assign(new Error('denied'), { status: 403 })),
    };
    const data = { records: [rec('a', 'Ana'), rec('b', 'Bia')], conflicts: [], index: { a: { list: 'L', ids: [1] }, b: { list: 'L', ids: [2] } } };
    const onDone = vi.fn();
    render(<I18nextProvider i18n={i18n}><DeleteShortButton data={data} flags={new Map()} api={api} onDone={onDone} /></I18nextProvider>);

    await userEvent.click(screen.getByRole('button', { name: 'Delete under 3 min (2)' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(2);
    expect(dialog.textContent).toContain('1:05');
    expect(api.recycleSurvey).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(within(dialog).getByRole('status').textContent).toBe('0 of 2');
    expect(dialog.textContent).toContain('Deleting');
    expect(dialog.textContent).toContain('Waiting');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeTruthy();

    release();
    await within(dialog).findByText('1 deleted, 1 failed.');
    expect(dialog.textContent).toContain('No permission to delete from this list.');
    expect(onDone).toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
