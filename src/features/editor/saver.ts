export const SAVE_DELAY_MS = 300;

export type SaveStatus = 'saved' | 'saving' | 'error';

/** Synchronous scratch copy of unsaved content, so an unload that cuts the real write short loses nothing. */
export interface DraftJournal {
  /** Remember `content` before the debounced write happens. */
  write(content: string): void;
  /** Forget `content` once it is safely stored; must be a no-op when the journal holds something newer. */
  clear(content: string): void;
}

/**
 * Debounces editor content into the vault. `lastSaved` is the content we last handed to `write`,
 * which lets the editor tell its own vault events apart from external modifications.
 * With a `journal`, every scheduled content is journaled synchronously and cleared once `write` has resolved.
 */
export class Saver {
  lastSaved: string;
  private pending: string | null = null;
  private failedContent: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    initial: string,
    private write: (content: string) => unknown,
    private delay = SAVE_DELAY_MS,
    private journal?: DraftJournal,
    private onStatus?: (status: SaveStatus, message?: string) => void,
  ) {
    this.lastSaved = initial;
  }

  /** Remember the latest content and (re)start the save timer. */
  schedule(content: string): void {
    this.pending = content;
    this.failedContent = null;
    this.journal?.write(content);
    this.clearTimer();
    this.timer = setTimeout(() => this.flush(), this.delay);
  }

  /** Drop any unsaved content (used when an external change replaces the document). */
  cancel(): void {
    this.pending = null;
    this.failedContent = null;
    this.clearTimer();
  }

  /** Re-attempt the last failed save, if any. */
  retry(): void {
    if (this.failedContent === null) return;
    this.pending = this.failedContent;
    this.failedContent = null;
    this.flush(true);
  }

  /** Write pending content now, if it differs from what was last saved. */
  flush(force = false): void {
    this.clearTimer();
    const content = this.pending;
    this.pending = null;
    if (content === null) return;
    if (!force && content === this.lastSaved) {
      this.journal?.clear(content);
      return;
    }
    this.lastSaved = content;
    this.onStatus?.('saving', undefined);
    let done: unknown;
    try {
      done = this.write(content);
    } catch (err) {
      this.failedContent = content;
      const msg = err instanceof Error ? err.message : String(err);
      this.onStatus?.('error', msg);
      console.error(err);
      return;
    }
    // Always track promise settlement so status updates and failures are surfaced.
    void Promise.resolve(done).then(
      () => {
        this.journal?.clear(content);
        if (this.pending === null && this.failedContent === null) this.onStatus?.('saved', undefined);
      },
      (err: unknown) => {
        this.failedContent = content;
        const msg = err instanceof Error ? err.message : String(err);
        this.onStatus?.('error', msg);
        console.error(err);
      },
    );
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }
}
