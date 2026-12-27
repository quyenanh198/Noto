import { app } from '../../app';
import { Icons } from '../../components/icons';
import { dirname, noteTitle } from '../../core/vault/path';
import type { VaultFile } from '../../core/types';
import { useIndexRevision, useVaultRevision } from '../../state/hooks';
import { useWorkspace } from '../../state/store';
import './home.css';

const RECENT_LIMIT = 6;

export function greeting(hour: number): string {
  if (hour < 5) return 'Good night';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** `5 minutes ago`, `yesterday`, or a date once it is more than a week back. */
export function timeAgo(then: number, now = Date.now()): string {
  const minutes = Math.round((now - then) / 60_000);
  if (minutes < 1) return 'just now';
  const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (minutes < 60) return relative.format(-minutes, 'minute');
  if (minutes < 24 * 60) return relative.format(-Math.round(minutes / 60), 'hour');
  const days = Math.round(minutes / (24 * 60));
  if (days <= 7) return relative.format(-days, 'day');
  return new Date(then).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** The first line of prose in a note, without front matter, headings and markdown punctuation. */
export function excerpt(content: string): string {
  const body = content.replace(/^---\r?\n[\s\S]*?\r?\n---(\r?\n|$)/, '');
  const line = body.split(/\r?\n/).find((l) => /[\p{L}\p{N}]/u.test(l) && !/^\s*(#{1,6}\s|```)/.test(l)) ?? '';
  return line
    .replace(/!?\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(?:[-*+>]|\d+\.)\s+(?:\[.\]\s+)?/, '')
    .replace(/(\*\*|__|~~|==|`|\*|_)(?=\S)(.*?\S)\1(?![\p{L}\p{N}])/gu, '$2')
    .trim()
    .slice(0, 160);
}

function RecentNote({ file }: { file: VaultFile }) {
  const folder = dirname(file.path);
  return (
    <button className="home-note" title={file.path} data-testid="home-note" data-path={file.path} onClick={() => useWorkspace.getState().openFile(file.path)}>
      <span className="home-note-title">{noteTitle(file.path)}</span>
      <span className="home-note-excerpt">{excerpt(file.content) || 'Empty note'}</span>
      <span className="home-note-meta">
        {folder && <span>{folder}</span>}
        <span>{timeAgo(file.mtime)}</span>
      </span>
    </button>
  );
}

/** Shown when no note is open. */
export function HomeView() {
  useVaultRevision();
  useIndexRevision();
  const now = new Date();
  const bookmarks = useWorkspace((s) => s.bookmarks);
  const notes = app.vault.getMarkdownFiles();
  const pinned = bookmarks.map((p) => app.vault.getFile(p)).filter((f): f is VaultFile => f !== undefined);
  const recent = [...notes].sort((a, b) => b.mtime - a.mtime).slice(0, RECENT_LIMIT);
  const tags = app.index.getTags().length;
  const run = (command: string) => () => void app.commands.execute(command);

  return (
    <div className="home-view" data-testid="home-view">
      <div className="home-content">
        <p className="home-date">{now.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <h1 className="home-greeting">{greeting(now.getHours())}</h1>
        <p className="home-summary">
          {notes.length} {notes.length === 1 ? 'note' : 'notes'} · {tags} {tags === 1 ? 'tag' : 'tags'}
        </p>
        <div className="home-actions">
          <button className="mod-cta" title={app.commands.withHotkey('Create new note', 'file:new')} onClick={run('file:new')}>
            <Icons.plus /> New note
          </button>
          <button className="home-action" onClick={run('daily-note:open')}>
            <Icons.calendar /> Today
          </button>
          <button className="home-action" title={app.commands.withHotkey('Quick switcher', 'switcher:open')} onClick={run('switcher:open')}>
            <Icons.search /> Find a note
          </button>
        </div>
        {pinned.length > 0 && (
          <section aria-labelledby="home-pinned">
            <h2 id="home-pinned" className="home-heading">
              Pinned
            </h2>
            <div className="home-notes">
              {pinned.map((file) => (
                <RecentNote key={file.path} file={file} />
              ))}
            </div>
          </section>
        )}
        {recent.length > 0 && (
          <section aria-labelledby="home-recent">
            <h2 id="home-recent" className="home-heading">
              Recently edited
            </h2>
            <div className="home-notes">
              {recent.map((file) => (
                <RecentNote key={file.path} file={file} />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
