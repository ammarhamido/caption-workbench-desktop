# Agent Instructions — Caption Workbench Desktop

Caption Workbench Desktop is an offline-first **Tauri v2** application (macOS `.app`/`.dmg`, Windows `.exe`/`.msi`, Linux) for converting, cleaning, merging, timing-syncing, and auto-fetching subtitles (`SRT`, `ASS/SSA`, `WebVTT`, `Windows-1256` Arabic, `Windows-1251` Cyrillic, `UTF-16`, `UTF-8`, etc.), plus live 4K video preview via `ffmpeg` and a localhost HTTP/1.1 Range server.

This repository is the **standalone Desktop edition**, separated from the EveryApp/Cloudflare web app (`src/routes/`, `src/db/`, `src/serverFunctions/`).

## Required Reading Before Non-Trivial Changes

- Read `handoff.md` (complete `v0.2.5` technical handoff), `.agents/skills/caption-workbench-desktop/SKILL.md`, and `ai-agents/README.md`.
- For architecture details, read `ai-agents/ARCHITECTURE.md`.
- For macOS/Windows/Linux prerequisites and GitHub Actions release builds, read `ai-agents/OS_BUILD_AND_SETUP.md`.
- For backlog and upcoming milestones (such as `libmpv` integration), read `ai-agents/ROADMAP_AND_TODO.md`.

## Repository Layout & Architecture Rules

- `src/desktop/`: React 19 SPA (`App.tsx`, `runner.ts`, `storage.ts`, `storage.test.ts`, `languages.ts`, `components/`, `pages/`).
- `src/server/subtitles/`: Pure TypeScript subtitle engine (`cue.ts`, `encoding.ts`, `parse.ts`, `write.ts`, `tools.ts`, `subtitles.test.ts`). Keep this directory runtime-agnostic (zero Node/Cloudflare/browser-DOM globals). Note `paint()` wraps non-empty lines individually in `<font color="...">...</font>`, and `merge()`/`mergePreset()` support `matchOverlap` + 7 `PALETTE` colours + `#RGB`/`#RRGGBB` custom hex (`normalizeHexColor()`).
- `src/client/`: Shared Base UI primitives (`components/ui/`), `Fields.tsx`, `FileDrop.tsx`, `PageHeader.tsx`, `ConfirmDelete.tsx`, `SegmentedToggle.tsx`, `lib/format.ts`, and `styles/app.css` (`openseo` light / `openseo-dark` dark tokens).
- `src-tauri/src/`: Rust Tauri v2 backend (`lib.rs`, `video_server.rs`, `fingerprint.rs`, `providers.rs`, `main.rs`).

### Non-Negotiable Desktop Rules

1. **Shell, Routing & Presets (`src/desktop/App.tsx`, `src/desktop/storage.ts`):**
   - Use `DesktopPage`, `DesktopShell`, `DesktopBackLink` (`src/desktop/components/DesktopShell.tsx`), `DesktopToolForm`, `OptionsCard` (`src/desktop/components/DesktopToolForm.tsx`), and `ColorField` (`src/desktop/components/ColorField.tsx`).
   - Share persisted preset changes across tabs via `useDesktopSettings()`, and keep working routes (`/fetch`, `/preset`, `/sync`, `/convert`, `/clean`, `/merge`, `/encoding`) mounted with `hidden` so switching tabs never drops open files, search results, or active timing edits.
2. **UI Styling (`src/desktop/desktop.css` + `src/client/styles/app.css`):**
   - Components use `@base-ui/react` (`render` prop, not Radix `asChild`).
   - Use theme tokens (`bg-card`, `bg-background`, `text-foreground`, `text-muted-foreground`, `border-border`, `text-primary`) and preserve `@source "../client";` and `@source ".";` in `src/desktop/desktop.css`.
   - Always check `dist-desktop/assets/*.css` is ~70+ KB after `pnpm build:desktop`.
3. **Drag & Drop (`src-tauri/tauri.conf.json`):**
   - Keep `"dragDropEnabled": false` on the main window so HTML5 `onDrop` continues working in `FileDrop`.
4. **Cross-OS Subprocesses & File Paths (`src-tauri/src/lib.rs`):**
   - macOS `.app` bundles do not inherit Homebrew `PATH`; `find_binary()` checks macOS Homebrew/system paths and Windows (`exe_dir`, `WinGet\Links`, `Scoop\shims`, `Chocolatey\bin`, `C:\ffmpeg\bin`) before `PATH`.
   - Always spawn Windows `ffmpeg`/`ffprobe` through `command_hidden()` (`CREATE_NO_WINDOW`) and guard concurrent remux jobs via `ActiveVideoJobs` (and keep `clear_video_cache` skipping `.tmp.` files).
   - Open user folders via `open_folder_in_file_manager` (`open` on macOS, `explorer` `spawn()` on Windows, `xdg-open` on Linux).
5. **Local 4K Video Streaming (`src-tauri/src/video_server.rs`):**
   - Local `.mp4`/`.mov`/`.webm` and remuxed `.mp4` streams are served via `http://127.0.0.1:<port>/video/<id>` with `512 KB` chunks, `HTTP/1.1 Keep-Alive`, and `206 Partial Content` byte ranges (not `asset://`, which fails in WebKit for large local media).

## Commands & Verification

```sh
pnpm install --frozen-lockfile
pnpm test                                      # Vitest unit tests (src/**/*.test.ts: subtitles + preset storage)
pnpm types:check                               # TypeScript typecheck (tsc --noEmit)
pnpm build:desktop                             # Production SPA bundle (dist-desktop/)
cargo test --manifest-path src-tauri/Cargo.toml
pnpm tauri dev                                 # Live desktop hot-reload
pnpm tauri build                               # Package native bundle (.dmg / .exe / .msi)
```

Releases are built across Windows (`x64`) and macOS (`arm64` + `x64`) via `.github/workflows/release.yml` when pushing a `v*` tag.
