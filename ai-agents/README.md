# AI Agent Handoff Guide — Caption Workbench Desktop

This folder contains everything a future AI coding agent needs to understand, maintain, improve, and build **Caption Workbench Desktop** across **macOS (Apple Silicon & Intel)**, **Windows (`.exe`)**, and **Linux**.

---

## 1. Project Overview

Caption Workbench Desktop is a standalone **Tauri v2** offline application (separated from the original EveryApp/Cloudflare web repo):

- **Frontend SPA:** `src/desktop/` (Vite config: `vite.desktop.config.ts`)
- **Pure Subtitle Engine:** `src/server/subtitles/` (zero Cloudflare/Node dependencies; tested with Vitest)
- **Shared UI Components & Tokens:** `src/client/` (Base UI primitives + Tailwind v4 theme tokens)
- **Rust / Tauri Backend:** `src-tauri/` (`lib.rs`, `video_server.rs`, `fingerprint.rs`, `providers.rs`)
- **Multi-OS CI/CD:** `.github/workflows/release.yml`

---

## 2. Documentation Map

- [`../handoff.md`](../handoff.md) — Complete `v0.2.5` snapshot, workflow details, technical constraints, and verified test counts
- Files inside `ai-agents/`:

| File | Purpose |
| --- | --- |
| [`README.md`](./README.md) | Entry point: quick commands, overview, and critical gotchas |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Deep dive into subtitle engine, desktop storage/presets, runner, 4K streaming, and Fetch |
| [`OS_BUILD_AND_SETUP.md`](./OS_BUILD_AND_SETUP.md) | Setup, prerequisites, and build commands for macOS, Windows (`.exe`), Linux, and CI |
| [`ROADMAP_AND_TODO.md`](./ROADMAP_AND_TODO.md) | Completed milestones and backlog for future improvements |

---

## 3. Quick Commands

```sh
# 1. Install JS dependencies
pnpm install --frozen-lockfile

# 2. Run Vitest unit tests (`src/**/*.test.ts`: subtitle tools, Windows-1256/1251 detection, overlap merge, custom hex, preset storage)
pnpm test

# 3. Typecheck TypeScript
pnpm types:check

# 4. Run Rust unit tests
cargo test --manifest-path src-tauri/Cargo.toml

# 5. Run Desktop App in live hot-reload dev mode (Tauri + Vite on :1420)
pnpm tauri dev

# 6. Build Desktop Frontend only (outputs to dist-desktop/)
pnpm build:desktop

# 7. Build Native Desktop Release (.app/.dmg on macOS, .exe/.msi on Windows)
pnpm tauri build
# Or specifically Apple Silicon on macOS:
pnpm tauri build --target aarch64-apple-darwin
```

---

## 4. Critical Gotchas (Read Before Editing!)

1. **Tailwind v4 CSS Scanning (`vite.desktop.config.ts` + `src/desktop/desktop.css`):**
   - `vite.desktop.config.ts` sets `root: src/desktop`. Tailwind v4 only scans inside `root` unless told otherwise.
   - `src/desktop/desktop.css` **must** keep:
     ```css
     @import "../client/styles/app.css";
     @source "../client";
     @source ".";
     ```
   - Without `@source "../client"`, shadcn/Base UI classes disappear from `dist-desktop/` and the UI becomes unstyled. Always check that `dist-desktop/assets/*.css` is ~70+ KB.

2. **Desktop Routing & Persistent Tab State (`src/desktop/App.tsx`):**
   - Always use `DesktopPage`, `DesktopShell`, `DesktopBackLink` (`src/desktop/components/DesktopShell.tsx`), `DesktopToolForm`, `OptionsCard` (`src/desktop/components/DesktopToolForm.tsx`), and `ColorField` (`src/desktop/components/ColorField.tsx`).
   - Reactive settings/preset changes (`presets`, `activePresetId`) propagate across tabs via `useDesktopSettings()` in `src/desktop/storage.ts`.
   - Working views (`/fetch`, `/preset`, `/sync`, `/convert`, `/clean`, `/merge`, `/encoding`) remain mounted and hidden via `hidden` when switching tabs so open videos, cues, offsets, and Fetch results stay intact.

3. **Tauri Drag & Drop (`src-tauri/tauri.conf.json`):**
   - Keep `"dragDropEnabled": false` on the main window so HTML5 `onDrop` works natively on `FileDrop` components.

4. **GUI `PATH`, Windows Subprocesses & External Binaries (`src-tauri/src/lib.rs`):**
   - GUI `.app` bundles launched from macOS Finder do **not** inherit Homebrew's `PATH`.
   - `find_binary()` checks `/opt/homebrew/bin` and `/usr/local/bin` on Unix, and `exe_dir`, `WinGet\Links`, `Scoop\shims`, `Chocolatey\bin`, and `C:\ffmpeg\bin` on Windows before `PATH`. On Windows, always spawn `ffmpeg`/`ffprobe` via `command_hidden()` (`CREATE_NO_WINDOW`).

5. **Opening User Folders (`open_folder_in_file_manager`):**
   - Use `open_folder_in_file_manager` (`openFolderInFileManager` in `src/desktop/storage.ts`), which runs `open` (macOS), `explorer` via `spawn()` (Windows), or `xdg-open` (Linux).

6. **After Any Change to Desktop UI or Rust:**
   - Run `pnpm test && pnpm types:check && pnpm build:desktop && cargo test --manifest-path src-tauri/Cargo.toml`.
   - On macOS, after `pnpm tauri build --target aarch64-apple-darwin`, update `/Applications/Caption Workbench.app` if testing the installed app.
