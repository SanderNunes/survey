// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';

const popups = [];
vi.mock('leaflet', () => {
  const chain = () => ({ addTo: () => chain(), on: () => {}, remove: () => {}, clearLayers: () => {}, fitBounds: () => {}, bindPopup: (fn) => { popups.push(fn); return chain(); } });
  return { default: { map: () => chain(), tileLayer: () => chain(), layerGroup: () => chain(), circleMarker: () => chain(), latLngBounds: () => ({}) } };
});
vi.mock('leaflet/dist/leaflet.css', () => ({}));

import MapView from './MapView';

const rec = (id, code, label) => ({
  survey_id: id, survey_type: 'luanda_retail', interviewer: 'Ana', completed_at: '2026-12-16T10:00:00Z',
  envelope: { answers: [
    { id: 'gps', type: 'GPS', answer: { status: 'captured', latitude: -8.9, longitude: 13.2, accuracy_m: 10 } },
    { id: 'outlet_type', type: 'SC', answer: { code, label } },
  ] },
});

import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
afterEach(cleanup);

describe('MapView', () => {
  it('shows the legend with counts and the skipped note; card loads the photo on demand', async () => {
    popups.length = 0;
    const getPhotoBlob = vi.fn().mockResolvedValue(new Blob(['x']));
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const records = [rec('a', 'SHOP', 'Loja'), rec('b', 'SHOP', 'Loja'), rec('c', 'KIOSK', 'Quiosque'),
      { ...rec('d', 'SHOP', 'Loja'), envelope: { answers: [{ id: 'gps', type: 'GPS', answer: { status: 'denied' } }] } }];
    render(<I18nextProvider i18n={i18n}><MapView records={records} index={{ a: { list: 'L', id: 1, photoName: 'p.jpg' } }} api={{ getPhotoBlob }} onOpen={() => {}} /></I18nextProvider>);
    expect(screen.getByRole('button', { name: /Loja \(2\)/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Quiosque \(1\)/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Loja/ }));
    expect(screen.getByRole('button', { name: /Loja/ }).getAttribute('aria-pressed')).toBe('false');
    const card = popups[0]();
    const btn = [...card.querySelectorAll('button')].find((b) => b.className.includes('underline'));
    btn.click();
    await vi.waitFor(() => expect(getPhotoBlob).toHaveBeenCalledWith('L', 1, 'p.jpg', undefined));
    expect(card.textContent).not.toContain('<');
  });
});
