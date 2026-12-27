// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Readable, Writable } from 'node:stream';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
// @ts-expect-error plain JS server module
import { createNotoHandler } from './server.js';

let tmpDir: string;
let vaultDir: string;
let distDir: string;
let handler: (req: unknown, res: unknown) => void;

interface TestResponse {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
  json: () => unknown;
}

function invoke(method: string, url: string, body?: string | Uint8Array, headers: Record<string, string> = {}): Promise<TestResponse> {
  const chunks = body === undefined ? [] : [typeof body === 'string' ? Buffer.from(body) : Buffer.from(body)];
  const req = Readable.from(chunks) as Readable & { method: string; url: string; headers: Record<string, string> };
  req.method = method;
  req.url = url;
  req.headers = { host: 'noto.local', ...headers };

  return new Promise((resolve) => {
    let status = 200;
    const outHeaders: Record<string, string> = {};
    const outChunks: Buffer[] = [];
    const res = new Writable({
      write(chunk, _enc, cb) {
        outChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        cb();
      },
    }) as Writable & {
      headersSent: boolean;
      writeHead: (code: number, hdrs?: Record<string, string | number>) => void;
    };
    res.headersSent = false;
    res.writeHead = (code: number, hdrs: Record<string, string | number> = {}) => {
      status = code;
      res.headersSent = true;
      for (const [k, v] of Object.entries(hdrs)) outHeaders[k.toLowerCase()] = String(v);
    };
    res.on('finish', () => {
      const buf = Buffer.concat(outChunks);
      resolve({ status, headers: outHeaders, body: buf, json: () => JSON.parse(buf.toString('utf8')) });
    });
    handler(req, res);
  });
}

beforeEach(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'noto-srv-'));
  vaultDir = path.join(tmpDir, 'vault');
  distDir = path.join(tmpDir, 'dist');
  await fs.mkdir(vaultDir, { recursive: true });
  await fs.mkdir(distDir, { recursive: true });
  await fs.writeFile(path.join(distDir, 'index.html'), '<!doctype html><html></html>');
  handler = createNotoHandler({ vaultDir, distDir });
});

afterEach(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
});

describe('Noto Node server hardening and sync APIs', () => {
  it('blocks foreign Origin writes and sets X-Content-Type-Options: nosniff', async () => {
    const bad = await invoke('POST', '/api/vault/file', JSON.stringify({ path: 'a.md', content: 'x' }), {
      'content-type': 'application/json',
      origin: 'https://evil.example',
    });
    expect(bad.status).toBe(403);
    expect(bad.headers['x-content-type-options']).toBe('nosniff');

    const ok = await invoke('POST', '/api/vault/file', JSON.stringify({ path: 'a.md', content: 'x' }), {
      'content-type': 'application/json',
      origin: 'http://noto.local',
    });
    expect(ok.status).toBe(200);
    expect(ok.headers['x-content-type-options']).toBe('nosniff');
  });

  it('sandboxes SVG files served from /api/vault/raw/ and returns 400 on malformed URI', async () => {
    await fs.mkdir(path.join(vaultDir, '.img'), { recursive: true });
    await fs.writeFile(path.join(vaultDir, '.img', 'x.svg'), '<svg/>');

    const svg = await invoke('GET', '/api/vault/raw/.img/x.svg');
    expect(svg.status).toBe(200);
    expect(svg.headers['content-security-policy']).toContain('sandbox');
    expect(svg.headers['x-content-type-options']).toBe('nosniff');

    const badUri = await invoke('GET', '/api/vault/raw/%E0%A4%A');
    expect(badUri.status).toBe(400);
  });

  it('detects optimistic concurrency conflicts when expectedMtime is stale', async () => {
    const r1 = await invoke('POST', '/api/vault/file', JSON.stringify({ path: 'note.md', content: 'v1', create: true }), {
      'content-type': 'application/json',
    });
    expect(r1.status).toBe(200);
    const { mtime } = r1.json() as { mtime: number };
    expect(typeof mtime).toBe('number');

    const stale = await invoke('POST', '/api/vault/file', JSON.stringify({ path: 'note.md', content: 'stale', expectedMtime: mtime - 5000 }), {
      'content-type': 'application/json',
    });
    expect(stale.status).toBe(409);
    const body = stale.json() as { error: string; serverContent: string };
    expect(body.error).toBe('conflict');
    expect(body.serverContent).toBe('v1');
  });

  it('supports binary upload via POST /api/vault/raw/ and delta sync via /api/vault/changes', async () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const up = await invoke('POST', '/api/vault/raw/.attachments/test.png', bytes, { 'content-type': 'image/png' });
    expect(up.status).toBe(200);

    const got = await invoke('GET', '/api/vault/raw/.attachments/test.png');
    expect(got.status).toBe(200);
    expect(got.headers['content-type']).toBe('image/png');
    expect(new Uint8Array(got.body)).toEqual(bytes);

    await invoke('POST', '/api/vault/file', JSON.stringify({ path: 'fresh.md', content: 'hi' }), { 'content-type': 'application/json' });
    const changes = await invoke('GET', '/api/vault/changes?since=0');
    expect(changes.status).toBe(200);
    const payload = changes.json() as { files: { path: string }[]; allPaths: string[] };
    expect(payload.files.map((f) => f.path)).toEqual(['fresh.md']);
    expect(payload.allPaths).toEqual(['fresh.md']);
  });
});
