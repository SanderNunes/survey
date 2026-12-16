// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';
import RecordsView from './RecordsView';
import { photoLoader } from './usePhoto';

afterEach(() => { cleanup(); photoLoader.clear(); window.localStorage.clear(); });

const rec = (id) => ({
  survey_id: id, survey_type: 'luanda_retail', interviewer: 'Ana', completed_at: '2026-12-16T10:00:00Z', started_at: '2026-12-16T09:50:00Z',
  envelope: { survey_type: 'luanda_retail', answers: [{ id: 'outlet_type', type: 'SC', answer: { code: 'SHOP', label: 'Loja' } }] },
});

describe('RecordsView gallery', () => {
  it('toggles to a photo-first gallery, remembers it and loads the photo through the api', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:p');
    URL.revokeObjectURL = vi.fn();
    const getPhotoBlob = vi.fn().mockResolvedValue(new Blob(['x']));
    const index = { a: { list: 'L', id: 1, photoName: 's_a.jpg', attachmentId: 'a' } };
    const onOpen = vi.fn();
    render(<I18nextProvider i18n={i18n}><RecordsView records={[rec('a')]} flags={new Map()} onOpen={onOpen} onClear={() => {}} index={index} api={{ getPhotoBlob }} /></I18nextProvider>);
    const gal = screen.getByRole('button', { name: /Galeria|Gallery/ });
    fireEvent.click(gal);
    expect(gal.getAttribute('aria-pressed')).toBe('true');
    expect(window.localStorage.getItem('luanda.admin.recordsMode')).toBe('gallery');
    await vi.waitFor(() => expect(getPhotoBlob).toHaveBeenCalledWith('L', 1, 's_a.jpg', 'a'));
    const cards = screen.getAllByRole('button').filter((b) => b.textContent.includes('Loja'));
    fireEvent.click(cards[0]);
    expect(onOpen).toHaveBeenCalled();
  });
});
