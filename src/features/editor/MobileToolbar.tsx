import type { EditorView } from '@codemirror/view';
import { insertWikilink, toggleBold, toggleChecklist, toggleHighlight, toggleItalic, toggleWrapSpec } from './formatting';

export interface MobileToolbarProps {
  getView: () => EditorView | null;
}

function insertPrefix(view: EditorView, prefix: string): void {
  const line = view.state.doc.lineAt(view.state.selection.main.from);
  view.dispatch({ changes: { from: line.from, insert: prefix } });
}

function insertText(view: EditorView, text: string): void {
  const { from, to } = view.state.selection.main;
  view.dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length } });
}

/** Compact touch formatting bar shown on narrow/mobile screens above the bottom ribbon. */
export function MobileToolbar({ getView }: MobileToolbarProps) {
  const run = (fn: (view: EditorView) => void) => () => {
    const view = getView();
    if (!view) return;
    fn(view);
    view.focus();
  };

  const preventBlur = (e: React.MouseEvent) => e.preventDefault();

  return (
    <div className="mobile-toolbar" role="toolbar" aria-label="Formatting" data-testid="mobile-toolbar">
      <button type="button" onMouseDown={preventBlur} onClick={run((v) => insertPrefix(v, '## '))} aria-label="Heading">
        H2
      </button>
      <button type="button" onMouseDown={preventBlur} onClick={run((v) => toggleBold(v))} aria-label="Bold">
        <strong>B</strong>
      </button>
      <button type="button" onMouseDown={preventBlur} onClick={run((v) => toggleItalic(v))} aria-label="Italic">
        <em>I</em>
      </button>
      <button type="button" onMouseDown={preventBlur} onClick={run((v) => toggleHighlight(v))} aria-label="Highlight">
        ==
      </button>
      <button type="button" onMouseDown={preventBlur} onClick={run((v) => toggleChecklist(v))} aria-label="Checklist">
        ☑
      </button>
      <button type="button" onMouseDown={preventBlur} onClick={run((v) => insertWikilink(v))} aria-label="Wikilink">
        [[]]
      </button>
      <button type="button" onMouseDown={preventBlur} onClick={run((v) => v.dispatch(toggleWrapSpec(v.state, '`')))} aria-label="Inline code">
        {'</>'}
      </button>
      <button type="button" onMouseDown={preventBlur} onClick={run((v) => insertText(v, '#'))} aria-label="Tag">
        #
      </button>
    </div>
  );
}
