import { lazy, Suspense, useEffect } from 'react';
import { app, bootstrap } from './app';
import { registerCoreCommands } from './commands/coreCommands';
import { Icons } from './components/icons';
import { noteTitle } from './core/vault/path';
import { ServerAdapter } from './core/vault/serverStorage';
import { BacklinksPane } from './features/backlinks/BacklinksPane';
import { MarkdownEditor } from './features/editor/MarkdownEditor';
import { ReadingView } from './features/editor/ReadingView';
import { FileExplorer } from './features/explorer/FileExplorer';
import { HomeView } from './features/home/HomeView';

const GraphView = lazy(() => import('./features/graph/GraphView').then((m) => ({ default: m.GraphView })));
import { OutlinePane } from './features/outline/OutlinePane';
import { CommandPalette } from './features/palette/CommandPalette';
import { QuickSwitcher } from './features/palette/QuickSwitcher';
import { SearchPane } from './features/search/SearchPane';
import { SettingsModal } from './features/settings/SettingsModal';
import { TagsPane } from './features/tags/TagsPane';
import { useIndexRevision, useVaultRevision } from './state/hooks';
import { isNarrow, onNarrowChange } from './state/narrow';
import { useWorkspace, type LeftTab, type RightTab } from './state/store';
import './styles/theme.css';
import './styles/app.css';

let bootstrapped: Promise<void> | null = null;

export default function App() {
  const ready = useWorkspace((s) => s.ready);
  const theme = useWorkspace((s) => s.theme);
  const fontSize = useWorkspace((s) => s.fontSize);

  useEffect(() => {
    bootstrapped ??= bootstrap();
    return registerCoreCommands();
  }, []);

  useEffect(() => {
    document.body.className = `theme-${theme}`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#5c3aa0' : '#d3c5ff');
    document.documentElement.style.setProperty('--font-size', `${fontSize}px`);
  }, [theme, fontSize]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      app.commands.handleKeydown(e);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The sidebars start closed on a phone, and come back when the window is widened again.
  useEffect(() => {
    let wide: { leftSidebarOpen: boolean; rightSidebarOpen: boolean } | null = null;
    const apply = (narrow: boolean) => {
      const { leftSidebarOpen, rightSidebarOpen, closeSidebars } = useWorkspace.getState();
      if (narrow) {
        wide = { leftSidebarOpen, rightSidebarOpen };
        closeSidebars();
      } else if (wide) useWorkspace.setState(wide);
    };
    if (isNarrow()) apply(true);
    return onNarrowChange(apply);
  }, []);

  // Track network connectivity and poll remote server vault for cross-device changes.
  useEffect(() => {
    const onOffline = () => useWorkspace.getState().setSaveStatus('offline', 'No internet connection');
    const onOnline = () => {
      const ws = useWorkspace.getState();
      if (ws.saveStatus === 'offline') ws.setSaveStatus('saved');
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    let lastSync = Date.now();
    const syncRemote = async () => {
      if (document.visibilityState === 'hidden' || !navigator.onLine) return;
      if (!(app.vault.adapter instanceof ServerAdapter)) return;
      const ws = useWorkspace.getState();
      if (ws.saveStatus === 'saving') return;
      try {
        const delta = await app.vault.adapter.pollChanges(lastSync);
        lastSync = delta.now;
        app.vault.applyRemoteDelta(delta, ws.saveStatus === 'error' ? ws.activeFile : null);
      } catch {
        // Silent background poll failure; active writes still report errors loudly.
      }
    };
    const onFocus = () => void syncRemote();
    const timer = window.setInterval(() => void syncRemote(), 30_000);
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('focus', onFocus);
      window.clearInterval(timer);
    };
  }, []);

  if (!ready) return <div className="loading-screen">Loading vault…</div>;

  return (
    <div className="app" data-testid="app">
      <Ribbon />
      <LeftSidebar />
      <Workspace />
      <RightSidebar />
      <DrawerBackdrop />
      <StatusBar />
      <CommandPalette />
      <QuickSwitcher />
      <SettingsModal />
    </div>
  );
}

/** Behind an open sidebar on a phone (hidden by CSS on wider screens); tapping it closes the sidebar. */
function DrawerBackdrop() {
  const open = useWorkspace((s) => s.leftSidebarOpen || s.rightSidebarOpen);
  const close = useWorkspace((s) => s.closeSidebars);
  return open ? <button className="drawer-backdrop" aria-label="Close sidebar" onClick={close} /> : null;
}

function Ribbon() {
  const ws = useWorkspace();
  const toggleLeft = (tab: LeftTab) => {
    if (ws.leftSidebarOpen && ws.leftTab === tab) ws.toggleLeftSidebar();
    else if (tab === 'search') ws.focusSearch();
    else ws.setLeftTab(tab);
  };
  return (
    <nav className="ribbon" aria-label="Ribbon">
      <button className={`clickable-icon ${!ws.activeFile && !ws.graphOpen ? 'is-active' : ''}`} title="Home" aria-label="Home" onClick={ws.goHome}>
        <Icons.home />
      </button>
      <button className={`clickable-icon ${ws.leftSidebarOpen && ws.leftTab === 'files' ? 'is-active' : ''}`} title="Files" aria-label="Files" onClick={() => toggleLeft('files')}>
        <Icons.files />
      </button>
      <button className={`clickable-icon ${ws.leftSidebarOpen && ws.leftTab === 'search' ? 'is-active' : ''}`} title={app.commands.withHotkey('Search', 'search:open')} aria-label="Search" onClick={() => toggleLeft('search')}>
        <Icons.search />
      </button>
      <button className={`clickable-icon ${ws.leftSidebarOpen && ws.leftTab === 'tags' ? 'is-active' : ''}`} title="Tags" aria-label="Tags" onClick={() => toggleLeft('tags')}>
        <Icons.tag />
      </button>
      <button className={`clickable-icon ${ws.graphOpen ? 'is-active' : ''}`} title={app.commands.withHotkey('Open graph view', 'graph:open')} aria-label="Graph view" onClick={() => ws.setGraphOpen(!ws.graphOpen)}>
        <Icons.graph />
      </button>
      <button className="clickable-icon" title="Open today's daily note" aria-label="Daily note" onClick={() => void app.commands.execute('daily-note:open')}>
        <Icons.calendar />
      </button>
      <div className="spacer" />
      <button className="clickable-icon" title="Toggle theme" aria-label="Toggle theme" onClick={ws.toggleTheme}>
        {ws.theme === 'dark' ? <Icons.sun /> : <Icons.moon />}
      </button>
      <button className="clickable-icon" title="Settings" aria-label="Settings" onClick={() => ws.setModal('settings')}>
        <Icons.settings />
      </button>
    </nav>
  );
}

function LeftSidebar() {
  const open = useWorkspace((s) => s.leftSidebarOpen);
  const tab = useWorkspace((s) => s.leftTab);
  const setTab = useWorkspace((s) => s.setLeftTab);
  const tabs: Array<[LeftTab, string]> = [
    ['files', 'Files'],
    ['search', 'Search'],
    ['tags', 'Tags'],
  ];
  return (
    <aside className={`sidebar left ${open ? '' : 'is-collapsed'}`} data-testid="left-sidebar">
      <div className="sidebar-tabs" role="tablist">
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`sidebar-tab ${tab === id ? 'is-active' : ''}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="sidebar-content">
        {tab === 'files' && <FileExplorer />}
        {tab === 'search' && <SearchPane />}
        {tab === 'tags' && <TagsPane />}
      </div>
    </aside>
  );
}

function RightSidebar() {
  const open = useWorkspace((s) => s.rightSidebarOpen);
  const tab = useWorkspace((s) => s.rightTab);
  const setTab = useWorkspace((s) => s.setRightTab);
  const activeFile = useWorkspace((s) => s.activeFile);
  const tabs: Array<[RightTab, string]> = [
    ['backlinks', 'Backlinks'],
    ['outline', 'Outline'],
    ['graph', 'Local graph'],
  ];
  return (
    <aside className={`sidebar right ${open ? '' : 'is-collapsed'}`} data-testid="right-sidebar">
      <div className="sidebar-tabs" role="tablist">
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`sidebar-tab ${tab === id ? 'is-active' : ''}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="sidebar-content">
        {!activeFile && <div className="pane-empty">No file is open.</div>}
        {activeFile && tab === 'backlinks' && <BacklinksPane path={activeFile} />}
        {activeFile && tab === 'outline' && <OutlinePane path={activeFile} />}
        {activeFile && tab === 'graph' && (
          <Suspense fallback={<div className="pane-empty">Loading graph…</div>}>
            <GraphView localTo={activeFile} />
          </Suspense>
        )}
      </div>
    </aside>
  );
}

function Workspace() {
  const ws = useWorkspace();
  useVaultRevision();
  const active = ws.activeFile;
  const mode = ws.getViewMode(active);
  const file = active ? app.vault.getFile(active) : undefined;

  return (
    <main className="workspace">
      <TabBar />
      <div className="view-header">
        <div className="view-header-title" data-testid="view-title">
          {ws.graphOpen ? 'Graph view' : active ? active : 'Home'}
        </div>
        <div className="view-header-actions">
          <button className="clickable-icon" title={app.commands.withHotkey('Navigate back', 'nav:back')} aria-label="Navigate back" onClick={ws.goBack} disabled={ws.historyIndex <= 0}>
            <Icons.arrowLeft />
          </button>
          <button className="clickable-icon" title={app.commands.withHotkey('Navigate forward', 'nav:forward')} aria-label="Navigate forward" onClick={ws.goForward} disabled={ws.historyIndex >= ws.history.length - 1}>
            <Icons.arrowRight />
          </button>
          {active && !ws.graphOpen && (
            <>
              <button
                className={`clickable-icon ${ws.bookmarks.includes(active) ? 'is-active' : ''}`}
                title={app.commands.withHotkey(ws.bookmarks.includes(active) ? 'Remove bookmark' : 'Bookmark note', 'bookmark:toggle')}
                aria-label={ws.bookmarks.includes(active) ? 'Remove bookmark' : 'Bookmark note'}
                onClick={() => ws.toggleBookmark(active)}
              >
                <Icons.star />
              </button>
              <button
                className={`clickable-icon wide-only ${ws.splitView ? 'is-active' : ''}`}
                title={app.commands.withHotkey('Toggle split view', 'view:toggle-split')}
                aria-label="Toggle split view"
                data-testid="toggle-split-view"
                onClick={ws.toggleSplitView}
              >
                <Icons.columns />
              </button>
              <button
                className="clickable-icon"
                title={app.commands.withHotkey(mode === 'source' ? 'Switch to reading view' : 'Switch to editing view', 'view:toggle-mode')}
                aria-label={mode === 'source' ? 'Reading view' : 'Editing view'}
                data-testid="toggle-view-mode"
                onClick={ws.toggleViewMode}
              >
                {mode === 'source' ? <Icons.book /> : <Icons.edit />}
              </button>
            </>
          )}
          <button className="clickable-icon narrow-only" title="More commands" aria-label="More commands" onClick={() => ws.setModal('commands')}>
            <Icons.more />
          </button>
          <button className={`clickable-icon ${ws.rightSidebarOpen ? 'is-active' : ''}`} title="Toggle right sidebar" aria-label="Toggle right sidebar" onClick={ws.toggleRightSidebar}>
            <Icons.panelRight />
          </button>
        </div>
      </div>
      <div className="view-content" data-testid="view-content">
        {ws.graphOpen ? (
          <Suspense fallback={<div className="loading-screen">Loading graph…</div>}>
            <GraphView />
          </Suspense>
        ) : !active || !file ? (
          <HomeView />
        ) : ws.splitView ? (
          <div className="split-view" data-testid="split-view">
            <div className="split-pane">
              <MarkdownEditor key={active} path={active} />
            </div>
            <div className="split-pane">
              <ReadingView key={active} path={active} />
            </div>
          </div>
        ) : mode === 'source' ? (
          <MarkdownEditor key={active} path={active} />
        ) : (
          <ReadingView key={active} path={active} />
        )}
      </div>
    </main>
  );
}

function TabBar() {
  const tabs = useWorkspace((s) => s.openTabs);
  const active = useWorkspace((s) => s.activeFile);
  const graphOpen = useWorkspace((s) => s.graphOpen);
  const setActiveTab = useWorkspace((s) => s.setActiveTab);
  const closeTab = useWorkspace((s) => s.closeTab);
  return (
    <div className="tab-bar" role="tablist" data-testid="tab-bar">
      {tabs.map((path) => (
        <div
          key={path}
          role="tab"
          aria-selected={!graphOpen && path === active}
          className={`tab ${!graphOpen && path === active ? 'is-active' : ''}`}
          title={path}
          onClick={() => setActiveTab(path)}
          onAuxClick={(e) => {
            if (e.button === 1) closeTab(path);
          }}
        >
          <span className="tab-title">{noteTitle(path)}</span>
          <button
            className="tab-close"
            aria-label={`Close ${noteTitle(path)}`}
            onClick={(e) => {
              e.stopPropagation();
              closeTab(path);
            }}
          >
            ×
          </button>
        </div>
      ))}
      <button className="clickable-icon tab-new" title={app.commands.withHotkey('New note', 'file:new')} aria-label="New note" onClick={() => void app.commands.execute('file:new')}>
        <Icons.plus />
      </button>
    </div>
  );
}

function StatusBar() {
  const active = useWorkspace((s) => s.activeFile);
  const saveStatus = useWorkspace((s) => s.saveStatus);
  const saveError = useWorkspace((s) => s.saveError);
  const requestRetrySave = useWorkspace((s) => s.requestRetrySave);
  useIndexRevision();
  const meta = active ? app.index.getMetadata(active) : undefined;
  const backlinks = active ? app.index.getBacklinks(active).length : 0;
  return (
    <footer className="status-bar" data-testid="status-bar">
      {saveStatus === 'saving' && <span className="status-pill is-saving">Saving…</span>}
      {saveStatus === 'offline' && <span className="status-pill is-offline">Offline</span>}
      {saveStatus === 'error' && (
        <span className="status-pill is-error" title={saveError ?? 'Save failed'} role="status">
          Save failed
          <button type="button" className="status-retry" onClick={requestRetrySave}>
            Retry
          </button>
        </span>
      )}
      {meta && <span>{backlinks} backlinks</span>}
      {meta && <span>{meta.wordCount} words</span>}
    </footer>
  );
}
