/**
 * Noto on Cloudflare: the static app plus the same /api/vault as server/server.js, with the notes in one
 * SQLite-backed Durable Object. A single object handles requests one at a time, so no write can interleave with another.
 */
import { isAllowed, type AccessEnv } from './access';
import { safePath, Vault, VaultError } from './vault';

export interface Env extends AccessEnv {
  VAULT: DurableObjectNamespace;
}

const MAX_BODY = 16 * 1024 * 1024;
const RAW_TYPES: Record<string, string> = { svg: 'image/svg+xml', json: 'application/json; charset=utf-8' };

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new VaultError(413, 'too_large');
  try {
    const body: unknown = JSON.parse(text || '{}');
    if (body && typeof body === 'object') return body as Record<string, unknown>;
  } catch {
    /* answered below */
  }
  throw new VaultError(400, 'invalid_json');
}

function raw(vault: Vault, encoded: string): Response {
  let path: string;
  try {
    path = decodeURIComponent(encoded);
  } catch {
    throw new VaultError(400, 'invalid_path');
  }
  const content = vault.read(safePath(path));
  if (content === null) throw new VaultError(404, 'not_found');
  const type = RAW_TYPES[path.split('.').pop()!.toLowerCase()] ?? 'text/plain; charset=utf-8';
  // Opened directly, an SVG is a document of this origin: the sandbox keeps any script in it from running.
  return new Response(content, {
    headers: { 'Content-Type': type, 'Cache-Control': 'private, no-cache', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" },
  });
}

export class NotoVault implements DurableObject {
  private readonly vault: Vault;

  constructor(private readonly state: DurableObjectState) {
    this.vault = new Vault(state.storage.sql);
  }

  async fetch(request: Request): Promise<Response> {
    try {
      return await this.route(request);
    } catch (e) {
      if (e instanceof VaultError) return json({ error: e.code }, e.status);
      console.error(e);
      return json({ error: 'server_error' }, 500);
    }
  }

  private async route(request: Request): Promise<Response> {
    const { vault } = this;
    const url = new URL(request.url);
    const query = () => safePath(url.searchParams.get('path'));
    const save = (change: () => void) => {
      this.state.storage.transactionSync(change);
      return json({ ok: true });
    };
    if (request.method === 'GET' && url.pathname.startsWith('/api/vault/raw/')) return raw(vault, url.pathname.slice('/api/vault/raw/'.length));

    switch (`${request.method} ${url.pathname}`) {
      case 'GET /api/vault':
        return json(vault.load());
      case 'POST /api/vault/file': {
        const body = await readBody(request);
        const path = safePath(body.path);
        return save(() => vault.write(path, typeof body.content === 'string' ? body.content : '', body.create === true));
      }
      case 'DELETE /api/vault/file': {
        const path = query();
        return save(() => vault.deleteFile(path));
      }
      case 'POST /api/vault/file/rename':
      case 'POST /api/vault/folder/rename': {
        const body = await readBody(request);
        const from = safePath(body.oldPath);
        const to = safePath(body.newPath);
        return save(() => vault.rename(from, to));
      }
      case 'POST /api/vault/folder': {
        const path = safePath((await readBody(request)).path);
        return save(() => vault.createFolder(path));
      }
      case 'DELETE /api/vault/folder': {
        const path = query();
        return save(() => vault.deleteFolder(path));
      }
    }
    throw new VaultError(404, 'not_found');
  }
}

/** The Access cookie travels with requests other sites trigger, so a write has to come from this site itself. */
function isForeignWrite(request: Request): boolean {
  if (request.method === 'GET' || request.method === 'HEAD') return false;
  const origin = request.headers.get('Origin');
  return origin !== null && origin !== new URL(request.url).origin;
}

export default {
  async fetch(request, env) {
    if (!(await isAllowed(request, env))) return json({ error: 'forbidden' }, 403);
    if (isForeignWrite(request)) return json({ error: 'origin_not_allowed' }, 403);
    const { pathname } = new URL(request.url);
    if (request.method === 'GET' && pathname === '/api/vault/ping') return json({ ok: true });
    if (pathname !== '/api/vault' && !pathname.startsWith('/api/vault/')) return json({ error: 'not_found' }, 404);
    const response = await env.VAULT.get(env.VAULT.idFromName('default')).fetch(request);
    const headers = new Headers(response.headers);
    headers.set('X-Content-Type-Options', 'nosniff');
    return new Response(response.body, { status: response.status, headers });
  },
} satisfies ExportedHandler<Env>;
