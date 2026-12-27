// @vitest-environment node
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { NotoVault } from './worker';

const { DatabaseSync } = process.getBuiltinModule('node:sqlite');
const ISSUER = 'https://team.cloudflareaccess.com';
const AUD = 'noto-aud';
const SITE = 'https://noto.test';

let keys: CryptoKeyPair;
let env: Parameters<typeof worker.fetch>[1];

/** Durable Object storage on Node's SQLite: same statements, same rollback on throw. */
function makeState() {
  const db = new DatabaseSync(':memory:');
  const sql = { exec: (query: string, ...values: (string | number)[]) => { const rows = db.prepare(query).all(...values); return { toArray: () => rows }; } };
  const transactionSync = (run: () => void) => {
    db.exec('BEGIN');
    try { run(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  return { storage: { sql, transactionSync } } as unknown as DurableObjectState;
}

const newKeys = () =>
  crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']) as Promise<CryptoKeyPair>;
const b64 = (data: ArrayBuffer | string) => Buffer.from(data as string).toString('base64url');
const token = async (claims: object = {}, signer = keys.privateKey, alg = 'RS256') => {
  const head = `${b64(JSON.stringify({ alg, kid: 'k1' }))}.${b64(JSON.stringify({ iss: ISSUER, aud: [AUD], exp: Date.now() / 1000 + 60, ...claims }))}`;
  return `${head}.${b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', signer, new TextEncoder().encode(head)))}`;
};
const call = async (method: string, path: string, body?: unknown, { jwt, origin }: { jwt?: string | null; origin?: string } = {}) => {
  const headers = new Headers(origin ? { Origin: origin } : {});
  const auth = jwt === undefined ? await token() : jwt;
  if (auth) headers.set('Cf-Access-Jwt-Assertion', auth);
  const init = { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) };
  return (await worker.fetch(new Request(SITE + path, init) as never, env, {} as never)) as unknown as Response;
};
const write = (path: string, content = path, create = false) => call('POST', '/api/vault/file', { path, content, create });
const rename = (oldPath: string, newPath: string, kind = 'file') => call('POST', `/api/vault/${kind}/rename`, { oldPath, newPath });
const load = async () => (await call('GET', '/api/vault')).json() as Promise<{ files: { path: string; content: string; mtime: number }[]; folders: string[] }>;
const paths = async () => { const { files, folders } = await load(); return { files: files.map((f) => f.path), folders }; };

beforeAll(async () => {
  keys = await newKeys();
  const jwk = { ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'k1' };
  vi.stubGlobal('fetch', async () => Response.json({ keys: [jwk] }));
});

beforeEach(() => {
  const vault = new NotoVault(makeState());
  env = { ACCESS_ISSUER: ISSUER, ACCESS_AUD: AUD, VAULT: { idFromName: (name: string) => name, get: () => vault } as unknown as DurableObjectNamespace };
});

describe('who may use the vault', () => {
  it('refuses a missing, foreign, expired or wrongly signed token', async () => {
    const bad = [null, 'junk', await token({ aud: ['other'] }), await token({ iss: 'https://evil' }), await token({ exp: 1 }), await token({}, (await newKeys()).privateKey), await token({}, keys.privateKey, 'none')];
    for (const jwt of bad) expect((await call('GET', '/api/vault', undefined, { jwt })).status).toBe(403);
    expect((await call('GET', '/api/vault/ping')).status).toBe(200);
  });

  it('stays closed when Access is not configured', async () => {
    env.ACCESS_AUD = '';
    expect((await call('GET', '/api/vault')).status).toBe(403);
  });

  it('refuses writes another site triggers', async () => {
    const body = { path: 'a.md', content: 'x' };
    expect((await call('POST', '/api/vault/file', body, { origin: 'https://evil.test' })).status).toBe(403);
    expect((await call('POST', '/api/vault/file', body, { origin: 'null' })).status).toBe(403);
    expect((await call('POST', '/api/vault/file', body, { origin: SITE })).status).toBe(200);
  });
});

describe('the vault', () => {
  it('stores notes with their parent folders', async () => {
    await write('Dự án/Nhà/ý tưởng.md', 'chào 👋');
    const { files, folders } = await load();
    expect(files).toEqual([{ path: 'Dự án/Nhà/ý tưởng.md', content: 'chào 👋', mtime: expect.any(Number) }]);
    expect(folders).toEqual(['Dự án', 'Dự án/Nhà']);
  });

  it('create does not overwrite, a plain write does', async () => {
    await write('a.md', '1', true);
    const again = await write('a.md', '2', true);
    expect([again.status, await again.json()]).toEqual([409, { error: 'exists' }]);
    await write('a.md', '3');
    expect((await load()).files[0].content).toBe('3');
  });

  it('keeps a folder when its last note is deleted', async () => {
    await write('f/a.md');
    await call('DELETE', '/api/vault/file?path=f%2Fa.md');
    expect(await paths()).toEqual({ files: [], folders: ['f'] });
  });

  it('renames a note over another and into a new folder', async () => {
    await write('a.md', 'A');
    await write('b.md', 'B');
    await rename('a.md', 'b.md');
    await rename('b.md', 'new/c.md');
    expect((await load()).files).toMatchObject([{ path: 'new/c.md', content: 'A' }]);
    expect((await rename('gone.md', 'x.md')).status).toBe(200);
  });

  it('renames and deletes a folder with exactly its own contents', async () => {
    for (const path of ['Ghi%/a.md', 'Ghi%/sâu/b.md', 'Ghi%2/c.md', 'Ghi_/d.md']) await write(path);
    await rename('Ghi%', 'moved/Mới', 'folder');
    expect(await paths()).toEqual({
      files: ['Ghi%2/c.md', 'Ghi_/d.md', 'moved/Mới/a.md', 'moved/Mới/sâu/b.md'],
      folders: ['Ghi%2', 'Ghi_', 'moved', 'moved/Mới', 'moved/Mới/sâu'],
    });
    await call('DELETE', `/api/vault/folder?path=${encodeURIComponent('moved/Mới')}`);
    expect(await paths()).toEqual({ files: ['Ghi%2/c.md', 'Ghi_/d.md'], folders: ['Ghi%2', 'Ghi_', 'moved'] });
  });

  it('refuses renames that would lose or orphan notes, and changes nothing', async () => {
    await write('a/x.md');
    await write('b/y.md');
    const before = await paths();
    expect((await rename('a', 'b', 'folder')).status).toBe(409);
    expect((await rename('a', 'a/inner', 'folder')).status).toBe(400);
    expect((await rename('a/x.md', 'b')).status).toBe(409);
    expect((await rename('a', 'new/deep/../../..', 'folder')).status).toBe(400);
    expect((await write('n/a.md/x.md')).status).toBe(200);
    expect((await write('b/y.md/deep/z.md')).status).toBe(409);
    expect((await paths()).files).toEqual([...before.files, 'n/a.md/x.md']);
  });

  it('rejects bad paths, bad JSON and notes too large for a row', async () => {
    for (const path of ['', '  ', '/', '../x', 'a/../../x', 5, 'a\0b']) expect((await call('POST', '/api/vault/file', { path })).status).toBe(400);
    expect((await call('POST', '/api/vault/file', '{')).status).toBe(400);
    expect((await write('big.md', 'ế'.repeat(2_600_000))).status).toBe(413);
    expect((await call('GET', '/api/other')).status).toBe(404);
    expect((await call('PUT', '/api/vault/file', {})).status).toBe(404);
  });

  it('serves a hidden file raw but keeps it out of the list', async () => {
    await write('.hình/a.svg', '<svg/>');
    expect(await paths()).toEqual({ files: [], folders: [] });
    const res = await call('GET', `/api/vault/raw/${encodeURIComponent('.hình')}/a.svg`);
    expect([res.headers.get('Content-Type'), await res.text()]).toEqual(['image/svg+xml', '<svg/>']);
    expect(res.headers.get('Content-Security-Policy')).toContain('sandbox');
    expect((await call('GET', '/api/vault/raw/none.svg')).status).toBe(404);
  });

  it('detects optimistic concurrency conflicts when expectedMtime does not match', async () => {
    const first = await call('POST', '/api/vault/file', { path: 'sync.md', content: 'v1', create: true });
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as { ok: boolean; mtime: number };
    expect(typeof firstBody.mtime).toBe('number');

    const conflict = await call('POST', '/api/vault/file', { path: 'sync.md', content: 'v2-stale', expectedMtime: firstBody.mtime - 1000 });
    expect(conflict.status).toBe(409);
    const conflictBody = (await conflict.json()) as { error: string; serverMtime: number; serverContent: string };
    expect(conflictBody.error).toBe('conflict');
    expect(conflictBody.serverMtime).toBe(firstBody.mtime);
    expect(conflictBody.serverContent).toBe('v1');

    const okRes = await call('POST', '/api/vault/file', { path: 'sync.md', content: 'v2', expectedMtime: firstBody.mtime });
    expect(okRes.status).toBe(200);
    expect((await load()).files[0].content).toBe('v2');
  });

  it('returns delta changes since a timestamp', async () => {
    await write('old.md', 'old');
    const mid = Date.now() + 1;
    await new Promise((r) => setTimeout(r, 5));
    await write('new.md', 'new');
    const res = await call('GET', `/api/vault/changes?since=${mid}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { files: { path: string }[]; allPaths: string[]; folders: string[]; now: number };
    expect(body.files.map((f) => f.path)).toEqual(['new.md']);
    expect(body.allPaths.sort()).toEqual(['new.md', 'old.md']);
    expect(typeof body.now).toBe('number');
  });

  it('uploads and serves binary image attachments via /api/vault/raw/', async () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const headers = new Headers({ 'Content-Type': 'image/png', 'Cf-Access-Jwt-Assertion': await token() });
    const put = (await worker.fetch(
      new Request(`${SITE}/api/vault/raw/.attachments/pic.png`, { method: 'POST', headers, body: pngBytes }) as never,
      env,
      {} as never,
    )) as unknown as Response;
    expect(put.status).toBe(200);
    // Attachments must not pollute the markdown file list
    expect((await paths()).files).toEqual([]);
    const get = await call('GET', '/api/vault/raw/.attachments/pic.png');
    expect(get.status).toBe(200);
    expect(get.headers.get('Content-Type')).toBe('image/png');
    expect(new Uint8Array(await get.arrayBuffer())).toEqual(pngBytes);
  });
});
