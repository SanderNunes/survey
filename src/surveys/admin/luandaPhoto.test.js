import { describe, expect, it, vi } from 'vitest';
import { attachmentIdOf, createLuandaAdminApi, pickAttachment } from './luandaAdminApi.js';

describe('photo name resolution', () => {
  it('reads the attachment id from the interview', () => {
    expect(attachmentIdOf({ answers: [{ id: 'branding_photo', answer: { attachment_id: 'abc' } }] })).toBe('abc');
    expect(attachmentIdOf({ answers: [] })).toBeNull();
  });
  it('picks the exact name, then the id, then a single image', () => {
    const files = [{ FileName: 's1_abc.jpg' }, { FileName: 'notes.txt' }];
    expect(pickAttachment(files, { name: 's1_abc.jpg' })).toBe('s1_abc.jpg');
    expect(pickAttachment(files, { name: 'wrong', attachmentId: 'abc' })).toBe('s1_abc.jpg');
    expect(pickAttachment(files, { name: 'wrong' })).toBe('s1_abc.jpg');
    expect(pickAttachment([{ FileName: 'a.jpg' }, { FileName: 'b.jpg' }], { name: 'x' })).toBeNull();
  });
});

describe('getPhotoBlob', () => {
  const make = (names, fail) => {
    const getBlob = vi.fn(async () => new Blob(['x']));
    const files = Object.assign(vi.fn(async () => names.map((FileName) => ({ FileName }))), {
      getByName: vi.fn((n) => ({ getBlob: fail.has(n) ? vi.fn(async () => { throw Object.assign(new Error('nf'), { status: 404 }); }) : getBlob })),
    });
    const sp = { web: { lists: { getByTitle: () => ({ items: { getById: () => ({ attachmentFiles: files }) } }) } } };
    return { api: createLuandaAdminApi(sp), files, getBlob };
  };
  it('downloads by name', async () => {
    const { api, getBlob } = make(['s_a.jpg'], new Set());
    await api.getPhotoBlob('L', 1, 's_a.jpg', 'a');
    expect(getBlob).toHaveBeenCalled();
  });
  it('falls back to the attachment list when the name is wrong', async () => {
    const { api, files } = make(['other_a.jpg'], new Set(['s_a.jpg']));
    await api.getPhotoBlob('L', 1, 's_a.jpg', 'a');
    expect(files.getByName).toHaveBeenLastCalledWith('other_a.jpg');
  });
  it('rethrows when nothing matches', async () => {
    const { api } = make([], new Set(['s_a.jpg']));
    await expect(api.getPhotoBlob('L', 1, 's_a.jpg', 'a')).rejects.toThrow('nf');
  });
});
