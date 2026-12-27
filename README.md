<div align="center">
  <img src="./public/icon.svg" alt="Noto Logo" width="84" height="84" />
  <h1>Noto</h1>
  <p><strong>A fast, local-first Markdown knowledge base in the spirit of Obsidian — right in your browser, self-hosted server, or Cloudflare Edge.</strong></p>

  <p>
    <a href="https://quyenanh198.github.io/Noto/"><img src="https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-7c3aed?style=for-the-badge&logo=github" alt="Live Demo" /></a>
    <img src="https://img.shields.io/badge/React-18-61dafb?style=for-the-badge&logo=react&logoColor=111" alt="React 18" />
    <img src="https://img.shields.io/badge/TypeScript-5-3178c6?style=for-the-badge&logo=typescript&logoColor=fff" alt="TypeScript" />
    <img src="https://img.shields.io/badge/CodeMirror-6-d30707?style=for-the-badge" alt="CodeMirror 6" />
    <img src="https://img.shields.io/badge/PWA-Installable-10b981?style=for-the-badge" alt="PWA" />
  </p>
</div>

---

## ✨ Why Noto?

**Noto** brings the speed and depth of a personal knowledge management (PKM) tool to the web without locking your notes into a proprietary format. Your notes are always plain `.md` files — whether stored in your browser, directly in a folder on your computer, on your own Mac/Docker server, or inside a SQLite-backed Cloudflare Durable Object.

- **Plain-text & future-proof** — standard Markdown, YAML frontmatter, `[[Wikilinks]]`, and `#nested/tags`.
- **Crash-safe editing** — synchronous draft journaling (`localStorage`) recovers unsaved keystrokes after reloads or crashes, paired with visible Save/Sync status and automatic retry when back online.
- **Vivid UI & Mobile-first** — custom `oklch` dark/light themes, Vietnamese-friendly typography (*Be Vietnam Pro* + *Noto Serif Display*), slide-over drawers, touch formatting toolbar, and installable PWA support.

---

## 🚀 Feature Highlights

### ✍️ Writing & Rich Markdown
- **CodeMirror 6 Live Preview** — inline styling for headings, bold/italic/strikethrough, `==highlights==`, clickable wikilinks, tags, horizontal rules, and interactive task checkboxes.
- **Split View (`Mod+Shift+E`)** — edit Markdown on the left while viewing rendered Reading View side-by-side on desktop.
- **Obsidian-style Callouts** — supports `> [!note]`, `> [!tip]`, `> [!warning]`, `> [!danger]`, custom titles, and foldable callouts (`> [!tip]- Title` / `> [!info]+ Title`).
- **Code Blocks with Copy Button** — fenced code blocks display their language badge and a one-click **Copy** button in Reading View.
- **Paste & Drop Images** — paste (`Cmd/Ctrl+V`) or drag-and-drop images directly into the editor; renders `![[image.png]]` and resized `![[image.png|320]]` embeds inline.
- **Mobile Formatting Toolbar** — sticky touch bar on narrow screens (`H2`, **B**, *I*, `==`, `☑`, `[[]]`, `</>`, `#`) that formats without dismissing the virtual keyboard.

### 🧠 Knowledge Graph & Discovery
- **`[[Wikilinks]]` & Auto-Link Rewriting** — renaming or moving any note or folder automatically updates every `[[link]]` across the entire vault.
- **Note & Section Embeds** — transclude whole notes (`![[Note]]`) or specific sections (`![[Note#Heading]]`) with cycle & depth protection.
- **Backlinks, Unlinked Mentions & Outline** — live right-sidebar panels showing incoming links, unlinked mentions, heading outline, and local neighborhood graph.
- **Interactive Graph View (`Mod+G`)** — force-directed `d3-force` canvas with global and local modes, tag/unresolved node toggles, orphan filter, and search filtering.
- **Full-Text Search (`Mod+Shift+F`)** — Obsidian-compatible query language supporting `"exact phrases"`, `-exclude`, `tag:#nested`, `path:folder`, `file:name`, and `/regex/i`.
- **Quick Switcher (`Mod+O`) & Aliases** — fuzzy search across note titles, folder paths, unresolved links, and YAML frontmatter `aliases` / `alias`.

### ⚡ Daily Workflow & Productivity
- **Home Dashboard** — personalized greeting, vault stats, **Pinned (Bookmarks)** section, and **Recently Edited** cards with clean prose excerpts.
- **Bookmarks (`Mod+Shift+B`)** — pin important notes directly from the view header; bookmarks follow renames and deletes automatically.
- **Daily Notes (`Mod+Shift+D`) & Templates** — opens or creates `Daily/YYYY-MM-DD.md`; if `Templates/Daily.md` exists, expands `{{date}}` and `{{title}}` automatically.
- **Command Palette (`Mod+P`)** — keyboard-first access to every command and shortcut.
- **Import & Export** — import individual `.md` files or entire folders, and export your full vault snapshot as JSON.

### 🔄 Multi-Device Sync, Storage & Security
Choose where your vault lives in **Settings → Vault**:

| Storage Backend | Best For | Multi-Device | Attachments | Offline |
| :--- | :--- | :---: | :---: | :---: |
| **Browser (IndexedDB)** | Zero-setup tryout / single device | — | Inline data URL | ✅ |
| **Local Folder (FSA API)** | Working directly on disk (Chrome/Edge) | Via iCloud/Dropbox/Git | Local folder | ✅ |
| **Self-Hosted Node Server** | Mac mini / Docker homelab (`/data/vault`) | ✅ Delta sync | ✅ `/api/vault/raw/` | PWA shell |
| **Cloudflare Workers + DO** | Always-on cloud vault behind CF Access | ✅ Delta sync | ✅ SQLite BLOB | PWA shell |

- **Optimistic Concurrency** — server & Cloudflare write APIs support `expectedMtime` conflict checks (`409 conflict`) to prevent silent cross-device overwrites.
- **Background Delta Sync** — polls `/api/vault/changes?since=...` on window focus and every 30s to pull edits from other devices seamlessly.
- **Hardened Endpoints** — Cloudflare Access JWT verification, CSRF `Origin` checks, `X-Content-Type-Options: nosniff`, and sandboxed CSP for served SVGs on both Cloudflare Worker and Node server.

---

## ⌨️ Keyboard Shortcuts

| Action | Shortcut | Action | Shortcut |
| :--- | :--- | :--- | :--- |
| Quick Switcher | `Mod + O` | Toggle Reading / Edit | `Mod + E` |
| Command Palette | `Mod + P` | Toggle Split View | `Mod + Shift + E` |
| Search All Files | `Mod + Shift + F` | Toggle Bookmark | `Mod + Shift + B` |
| Open Graph View | `Mod + G` | Today's Daily Note | `Mod + Shift + D` |
| New Note | `Mod + Alt + N` | Bold / Italic | `Mod + B` / `Mod + I` |
| Close Tab | `Mod + Alt + W` | Insert `[[Wikilink]]` | `Mod + K` |
| Navigate Back / Forward | `Alt + ←/→` (`Ctrl+Alt+←/→` macOS) | Toggle Checklist | `Mod + L` |
| Open Settings | `Mod + ,` | Zoom In / Out | `Mod + =` / `Mod + -` |

> `Mod` is `Cmd` on macOS and `Ctrl` on Windows/Linux.

---

## 🏗️ Architecture

```mermaid
flowchart LR
  UI["React 18 UI\n(features/*, App.tsx)"] --> Store["Zustand Store\n(state/store.ts)"]
  UI --> Cmd["CommandRegistry\n(commands/*)"]
  UI --> Vault["Vault (In-Memory)\n(core/vault/Vault.ts)"]
  Vault --> Index["MetadataIndex\n(links, backlinks, tags, aliases, graph)"]
  Vault --> Adapter{"StorageAdapter"}
  Adapter --> IDB["IndexedDBAdapter"]
  Adapter --> FSA["FileSystemAccessAdapter"]
  Adapter --> SRV["ServerAdapter (/api/vault)"]
  SRV --> Node["server/server.js\n(Disk /data/vault)"]
  SRV --> CF["cloud/worker.ts\n(Cloudflare DO SQLite)"]
```

### Project Layout

```text
src/
  app.ts                  Singleton services (vault, metadata index, commands) & bootstrap()
  App.tsx                 Layout shell: ribbon, sidebars, tab bar, split view, status bar, modals
  core/
    vault/                Vault, StorageAdapter (IDB, FSA, Server), linkRewrite, path helpers
    markdown/             CommonMark/wikilink/tag/alias parser & DOMPurify-sanitized renderer
    index/                Reactive MetadataIndex (backlinks, unresolved links, tags, graph)
    search/               Full-text query engine & fuzzy matcher
  state/                  Persisted Zustand workspace store, narrow-screen & revision hooks
  commands/               CommandRegistry & built-in commands/hotkeys
  features/               Self-contained UI modules (editor, explorer, graph, home, palette, search, settings, tags, outline, backlinks)
server/                   Zero-dependency Node HTTP server (static dist + /api/vault + /api/vault/raw)
cloud/                    Cloudflare Worker + SQLite Durable Object + Access JWT guard
public/                   PWA manifest, icon, and Service Worker
e2e/                      Playwright end-to-end test suite
```

---

## 🛠️ Development

```sh
npm install
npm run dev          # Start Vite dev server at http://localhost:5173
npm run typecheck    # TypeScript check for app + Cloudflare Worker
npm test             # Run Vitest unit & integration tests (466 tests)
npm run build        # Production build (tsc -b && vite build)
npm run build:cloud  # Production build + Cloudflare Worker typecheck & _headers
npm run e2e          # Playwright E2E against production build (stop dev server first)
```

> **Note on E2E:** `npm run e2e` builds the production bundle and serves it via `vite preview --port 5173 --strictPort` with `reuseExistingServer: false`, so stop `npm run dev` before running it.

---

## ☁️ Deployment

### 1. GitHub Pages (Static / Browser & Local Folder Vault)
Every push to `main` triggers `.github/workflows/deploy.yml` and publishes to GitHub Pages. Enable **Settings → Pages → Source: GitHub Actions** once on the repository. Sub-path builds use `VITE_BASE_PATH` (defaults to `/`).

### 2. Self-Hosted Docker / Node Server
```sh
docker build -t noto .
docker run -p 8080:8080 -v /path/to/vault:/data/vault noto
```
Serves the production UI and `/api/vault` backed by real Markdown files in `/data/vault` (configurable via `NOTO_VAULT_DIR` and `PORT`).

### 3. Cloudflare Workers + Durable Objects
```sh
npm run deploy:cloud
```
- Stores notes and binary attachments in a SQLite-backed Durable Object with 30-day point-in-time recovery.
- Protected by Cloudflare Access — the Worker independently verifies the `Cf-Access-Jwt-Assertion` JWT against `ACCESS_ISSUER` and `ACCESS_AUD` in `cloud/wrangler.jsonc`.
