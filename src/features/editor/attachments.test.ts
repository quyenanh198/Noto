import { describe, expect, it, vi } from 'vitest';
import { ServerAdapter } from '../../core/vault/serverStorage';
import { MemoryAdapter } from '../../core/vault/storage';
import { attachmentPathFor, saveImageAttachment } from './attachments';

describe('attachments', () => {
  it('builds a safe hidden attachment path with timestamp', () => {
    const p = attachmentPathFor('My Photo (1).PNG', Date.UTC(2026, 11, 27, 10, 20, 30));
    expect(p).toBe('.attachments/20261227-102030-My-Photo-1.png');
  });

  it('uploads images to ServerAdapter and returns a wikilink embed', async () => {
    const adapter = new ServerAdapter();
    const uploadSpy = vi.spyOn(adapter, 'uploadRaw').mockResolvedValue('/api/vault/raw/.attachments/x.png');
    const file = new File([new Uint8Array([1, 2, 3])], 'shot.png', { type: 'image/png' });
    const md = await saveImageAttachment(adapter, file, Date.UTC(2026, 0, 2, 3, 4, 5));
    expect(uploadSpy).toHaveBeenCalledWith('.attachments/20260102-030405-shot.png', file, 'image/png');
    expect(md).toBe('![[.attachments/20260102-030405-shot.png]]');
  });

  it('falls back to a markdown data URL image for non-server adapters', async () => {
    const adapter = new MemoryAdapter();
    const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'tiny.png', { type: 'image/png' });
    const md = await saveImageAttachment(adapter, file);
    expect(md).toMatch(/^!\[tiny\.png\]\(data:image\/png;base64,/);
  });
});
