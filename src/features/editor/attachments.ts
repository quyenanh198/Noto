import type { StorageAdapter } from '../../core/types';
import { ServerAdapter } from '../../core/vault/serverStorage';

const MAX_INLINE_IMAGE_BYTES = 2 * 1024 * 1024;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Build a vault-relative hidden attachment path `.attachments/YYYYMMDD-HHMMSS-safe-name.ext`. */
export function attachmentPathFor(name: string, now = Date.now()): string {
  const d = new Date(now);
  const stamp = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
  const dot = name.lastIndexOf('.');
  const rawBase = dot > 0 ? name.slice(0, dot) : name;
  const rawExt = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '') : 'png';
  const safeBase =
    rawBase
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'image';
  return `.attachments/${stamp}-${safeBase}.${rawExt || 'png'}`;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read image'));
    reader.readAsDataURL(file);
  });
}

/**
 * Persist an image file pasted or dropped into the editor and return the Markdown snippet to insert.
 * On Server/Cloudflare vaults, uploads to `/api/vault/raw/.attachments/...` and inserts `![[...]]`.
 * On local/browser vaults, embeds small images as inline data URLs.
 */
export async function saveImageAttachment(adapter: StorageAdapter, file: File, now = Date.now()): Promise<string> {
  const name = file.name || 'image.png';
  if (adapter instanceof ServerAdapter) {
    const target = attachmentPathFor(name, now);
    await adapter.uploadRaw(target, file, file.type || 'image/png');
    return `![[${target}]]`;
  }
  if (file.size > MAX_INLINE_IMAGE_BYTES) {
    throw new Error('Image is larger than 2 MB (switch to server storage for larger attachments).');
  }
  const url = await readAsDataUrl(file);
  const safeAlt = name.replace(/[\[\]]/g, '');
  return `![${safeAlt}](${url})`;
}
