/**
 * The note vault as two SQLite tables, with the behaviour of the folder on disk that server/server.js uses:
 * parents appear by themselves, empty folders stay, renaming something that is not there does nothing.
 */
export class VaultError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly extra?: Record<string, unknown>,
  ) {
    super(code);
  }
}

type Value = string | number | Uint8Array;
/** The part of Durable Object storage this needs, so tests can run it on Node's SQLite. */
export interface Sql {
  exec(query: string, ...values: Value[]): { toArray(): Record<string, unknown>[] };
}

// A Durable Object row holds 8 MB at most, path included.
const MAX_NOTE_BYTES = 7_500_000;
const MAX_RAW_BYTES = 7_500_000;

export function safePath(value: unknown): string {
  if (typeof value !== 'string') throw new VaultError(400, 'invalid_path');
  const parts = value.replace(/\\/g, '/').split('/').filter((part) => part !== '' && part !== '.');
  if (!parts.length || !value.trim() || parts.includes('..') || value.includes('\0') || value.length > 1024) {
    throw new VaultError(400, 'invalid_path');
  }
  return parts.join('/');
}

const isHidden = (path: string) => path.split('/').some((part) => part.startsWith('.'));
const INSIDE = "substr(path, 1, length(?) + 1) = ? || '/'";

/** Every method is meant to run inside one transaction. */
export class Vault {
  constructor(private readonly sql: Sql) {
    sql.exec('CREATE TABLE IF NOT EXISTS files (path TEXT PRIMARY KEY, content TEXT NOT NULL, mtime REAL NOT NULL) WITHOUT ROWID');
    sql.exec('CREATE TABLE IF NOT EXISTS folders (path TEXT PRIMARY KEY) WITHOUT ROWID');
    sql.exec('CREATE TABLE IF NOT EXISTS attachments (path TEXT PRIMARY KEY, data BLOB NOT NULL, content_type TEXT NOT NULL, mtime REAL NOT NULL) WITHOUT ROWID');
  }

  private has(table: 'files' | 'folders', path: string): boolean {
    return this.sql.exec(`SELECT 1 FROM ${table} WHERE path = ?`, path).toArray().length > 0;
  }

  private addFolder(path: string): void {
    const parts = path.split('/');
    for (let i = 1; i <= parts.length; i++) {
      const folder = parts.slice(0, i).join('/');
      if (this.has('files', folder)) throw new VaultError(409, 'exists');
      this.sql.exec('INSERT OR IGNORE INTO folders (path) VALUES (?)', folder);
    }
  }

  private addParents(path: string): void {
    const end = path.lastIndexOf('/');
    if (end > 0) this.addFolder(path.slice(0, end));
  }

  load() {
    const files = this.sql.exec('SELECT path, content, mtime FROM files ORDER BY path').toArray() as { path: string; content: string; mtime: number }[];
    const folders = this.sql.exec('SELECT path FROM folders ORDER BY path').toArray() as { path: string }[];
    return {
      files: files.filter((file) => !isHidden(file.path)).map(({ path, content, mtime }) => ({ path, content, mtime })),
      folders: folders.map((folder) => folder.path).filter((path) => !isHidden(path)),
    };
  }

  changes(since: number) {
    const now = Date.now();
    const rows = this.sql.exec('SELECT path, content, mtime FROM files WHERE mtime >= ? ORDER BY path', since).toArray() as {
      path: string;
      content: string;
      mtime: number;
    }[];
    const all = this.sql.exec('SELECT path FROM files ORDER BY path').toArray() as { path: string }[];
    const folders = this.sql.exec('SELECT path FROM folders ORDER BY path').toArray() as { path: string }[];
    return {
      files: rows.filter((file) => !isHidden(file.path)).map(({ path, content, mtime }) => ({ path, content, mtime })),
      allPaths: all.map((r) => r.path).filter((path) => !isHidden(path)),
      folders: folders.map((folder) => folder.path).filter((path) => !isHidden(path)),
      now,
    };
  }

  read(path: string): string | null {
    const [row] = this.sql.exec('SELECT content FROM files WHERE path = ?', path).toArray();
    return row ? (row.content as string) : null;
  }

  readRaw(path: string): { data: Uint8Array; contentType: string } | null {
    const [row] = this.sql.exec('SELECT data, content_type FROM attachments WHERE path = ?', path).toArray();
    if (!row) return null;
    const raw = row.data;
    const data = raw instanceof Uint8Array ? raw : new Uint8Array(raw as ArrayBuffer);
    return { data, contentType: String(row.content_type) };
  }

  writeRaw(path: string, data: Uint8Array, contentType: string): number {
    if (data.byteLength > MAX_RAW_BYTES) throw new VaultError(413, 'too_large');
    const mtime = Date.now();
    this.sql.exec('INSERT OR REPLACE INTO attachments (path, data, content_type, mtime) VALUES (?, ?, ?, ?)', path, data, contentType, mtime);
    return mtime;
  }

  write(path: string, content: string, create: boolean, expectedMtime?: number): number {
    if (new TextEncoder().encode(content).length > MAX_NOTE_BYTES) throw new VaultError(413, 'too_large');
    if (this.has('folders', path) || (create && this.has('files', path))) throw new VaultError(409, 'exists');
    if (expectedMtime !== undefined) {
      const [existing] = this.sql.exec('SELECT content, mtime FROM files WHERE path = ?', path).toArray() as {
        content: string;
        mtime: number;
      }[];
      if (existing && Math.abs(existing.mtime - expectedMtime) > 1) {
        throw new VaultError(409, 'conflict', { serverMtime: existing.mtime, serverContent: existing.content });
      }
    }
    this.addParents(path);
    const mtime = Date.now();
    this.sql.exec('INSERT OR REPLACE INTO files (path, content, mtime) VALUES (?, ?, ?)', path, content, mtime);
    return mtime;
  }

  deleteFile(path: string): void {
    this.sql.exec('DELETE FROM files WHERE path = ?', path);
  }

  createFolder(path: string): void {
    this.addFolder(path);
  }

  deleteFolder(path: string): void {
    for (const table of ['files', 'folders']) this.sql.exec(`DELETE FROM ${table} WHERE path = ? OR ${INSIDE}`, path, path, path);
  }

  rename(from: string, to: string): void {
    if (from === to) return;
    if (this.has('files', from)) {
      if (this.has('folders', to)) throw new VaultError(409, 'exists');
      this.addParents(to);
      this.sql.exec('DELETE FROM files WHERE path = ?', to);
      this.sql.exec('UPDATE files SET path = ? WHERE path = ?', to, from);
      return;
    }
    if (!this.has('folders', from)) return;
    if (to.startsWith(`${from}/`)) throw new VaultError(400, 'invalid_path');
    const taken = ['files', 'folders'].some((table) => this.sql.exec(`SELECT 1 FROM ${table} WHERE ${INSIDE} LIMIT 1`, to, to).toArray().length);
    if (taken || this.has('files', to)) throw new VaultError(409, 'exists');
    this.addParents(to);
    this.sql.exec('DELETE FROM folders WHERE path = ?', to);
    for (const table of ['files', 'folders']) {
      this.sql.exec(`UPDATE ${table} SET path = ? || substr(path, length(?) + 1) WHERE path = ? OR ${INSIDE}`, to, from, from, from, from);
    }
  }
}
