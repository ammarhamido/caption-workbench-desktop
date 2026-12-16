# Agent Handoff — Caption Workbench Desktop

> **Scope:** Standalone offline-first **Tauri v2** desktop application (`macOS`, `Windows`, `Linux`).
> Separated completely from the legacy EveryApp/Cloudflare web repository (`/Users/ammar/caption-workbench`, kept on `main` at `c7b3cb1`). Do **not** re-introduce EveryApp, Cloudflare Workers, D1/R2, Drizzle, or `@tanstack/react-router` code into this repository.

---

## 1. Project Identity & Current State

- **Repository Path:** `/Users/ammar/caption-workbench-desktop`
- **Git Branch & Head:** `main` (`0.2.5` — Overlap cue matching in Preset & Merge, per-line `<font>` wrapping, auto-saved Preset edits)
- **App Name / Identifier:** `Caption Workbench` / `com.ammarhamido.captionworkbench`
- **Current Version:** `0.2.5` (aligned across `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json`)
- **Targets Supported:**
  - **macOS:** Apple Silicon (`aarch64-apple-darwin`) and Intel (`x86_64-apple-darwin`) `.app` / `.dmg`
  - **Windows:** 64-bit (`x86_64-pc-windows-msvc`) `.exe` (NSIS) / `.msi`
  - **Linux:** Native Tauri bundles (`.AppImage` / `.deb`)
- **Local macOS Installed App:** `/Applications/Caption Workbench.app` (`CFBundleShortVersionString`: `0.2.5`)
- **GitHub Releases History Note:** Earlier tags `v0.2.0` (`8aa256f`), `v0.2.1` (`08aa9f1`), and `v0.2.2` (`93083f2`) were built via GitHub Actions on the original repo's `desktop-tauri` branch before splitting into this standalone directory.

### Recent Git History (`main` in `/Users/ammar/caption-workbench-desktop`)

```text
2c63528 Sync handoff.md and ROADMAP_AND_TODO.md with v0.2.5
ae380f1 Add Match overlapping cues (Overlap) option to Preset and Merge (v0.2.5)
b046e67 Wrap multi-line subtitle colours per line and auto-save Preset edits (v0.2.4)
5fc3c9a Add customizable Merge Presets, 7-color + Custom Hex selector, and reactive Fetch preset binding (v0.2.3)
ee866a7 Add standalone desktop agent handoff.md
782d370 Update OS_BUILD_AND_SETUP.md for implemented Windows fixes and release.yml
26dbb14 Separate standalone Caption Workbench Desktop (Tauri v2) from web app and update AGENTS.md
93083f2 Remove Fast Sync Proxy (720p) feature while preserving streaming, UI, and tab-state improvements
b5083ac Keep tab/route state mounted, improve dark-mode tabs, and guard active ffmpeg jobs (v0.2.2)
08aa9f1 Optimize x265/4K Sync performance, add Fast Sync Proxy (720p), and update ai-agents docs (v0.2.1)
8aa256f Prepare Windows build compatibility, bump version to 0.2.0, and add multi-OS release workflow
8294e35 Fix 4K video playback via local HTTP Range streaming server and normalize downloaded subtitle extensions to .srt
fd5139a Add Russian and Ukrainian support, configurable automatic Fetch languages, and extra files in Preset folder
```

---

## 2. Exact Implemented Features (User Workflows)

### A. Customizable UTF-8 + Merge Presets & Custom Hex (`src/desktop/pages/PresetPage.tsx`, `src/desktop/components/ColorField.tsx`, `src/desktop/runner.ts`)
- Accepts **Base file**, **File to merge**, plus optional **Extra subtitle files** (e.g., Russian/Ukrainian tracks).
- Auto-detects encodings in `src/server/subtitles/encoding.ts` (`UTF-8`, `UTF-16`, `Windows-1256` Arabic, `Windows-1251` Russian/Ukrainian Cyrillic, `Windows-1252`, ISO-8859-1/2/5/15).
- Persists named presets (`presets` + `activePresetId` in `settings.json` via `storage.ts`, reactive across tabs via `useDesktopSettings()`), allowing users to create (`+ New Preset`), edit with instant auto-save, reset the default, or delete custom presets; `paint()` in `tools.ts` wraps each non-empty line in `<font color="...">...</font>` individually so multi-line cues preserve colours cleanly in line-based players even when `joinLines` is off.
- Editable rules per preset: `name`, `mode` (`nearest` / `simple`), `thresholdMs`, **`joinLines`** (`Join each subtitle's lines first`), **`matchOverlap`** (`Match overlapping cues (Overlap)` — falls back from `thresholdMs` to meaningful time overlap and consolidates split secondary lines cleanly into the base cue), `baseColor` & `mergeColor` (`7` `PALETTE` colors + **`Custom Hex…`** picker/`#RRGGBB` validated via `normalizeHexColor`), and `mergeOnTop`.
- Saves outputs + archive (`srt-<base>.zip`), and when `settings.autoSaveDir` is set, writes all SRT outputs into `<autoSaveDir>/srt-<base-name>/`.

### B. Automatic Subtitle Downloader (`FetchPage.tsx`, `fingerprint.rs`, `providers.rs`, `languages.ts`)
- **Video Fingerprinting (`fingerprint_video`):** Computes the OpenSubtitles 64-bit `moviehash` (byte size + first 64 KB + tail 64 KB — sub-millisecond regardless of file size/codec) and parses movie/episode metadata (title, year, season/episode, resolution, source, codec, release group).
- **Parallel Multi-Provider Search (`search_subtitles`, `test_provider_key`):** Queries **OpenSubtitles** (REST API + optional JWT login), **SubDL**, and **SubSource** concurrently with optional **TMDB** ID resolution (`tmdb_token`), 300s in-memory search caching (`CACHE_TTL`), smart candidate scoring (`hashMatch`, release group, source, resolution, codec, non-HI), and configurable auto-fetch languages (`SUPPORTED_LANGUAGES`: `en`, `ar`, `ru`, `uk`, `fr`, `de`, `es`, `tr`).
- **Download & One-Click Handoff (`download_subtitle`):** Extracts `.zip` payloads in-memory with `fflate`, selects the best matching subtitle inside multi-file archives, normalizing extensions cleanly to `.srt` via `ensureSubtitleFilename()`, reads the active preset via `getActivePreset(currentSettings)`, shows a preset selector + live option summary, and runs either:
  - **Download & Run Preset** -> runs `runDesktopTool("preset", ..., { presetName, ...presetToMergeOptions(activePreset) })` and auto-saves into `<autoSaveDir>/srt-<name>/`
  - **Merge & Open in 4K Sync** -> runs `mergePreset(..., presetToMergeOptions(activePreset))` and sends `SyncHandoff` (`videoPath`, `subtitleName`, `subtitleBytes`) to `SyncPage`.
- Note: **Fetch** always hashes the original video file on disk and never invokes `ffmpeg` or modifies the video.

### C. 4K Video Sync (`Sync & 4K`) & Batch Shift (`SyncPage.tsx`, `video_server.rs`, `lib.rs`)
- **Local HTTP/1.1 Range Streaming (`src-tauri/src/video_server.rs`):**
  - Binds `127.0.0.1:0` and serves `/video/<id>` with **`512 KB` read chunks** (`STREAM_CHUNK`), `TCP_NODELAY`, **`HTTP/1.1 Keep-Alive`** (`KEEP_ALIVE_IDLE_SECS = 15`), `HEAD`, `OPTIONS`, and `206 Partial Content` byte ranges (including suffix ranges).
  - Used instead of Tauri `asset://` because `WKWebView` / WebView `<video>` fails to seek/stream large local media over `asset://`.
- **Video Preparation (`prepare_video_preview`):**
  - Inspects containers/streams via `ffprobe` (`probe_video`).
  - **Direct Play (`mode: "direct"`):** `.mp4`/`.mov`/`.m4v`/`.webm` with browser-compatible audio (`aac`, `mp3`, `opus`, `vorbis`, `flac`, `alac`, `pcm_*`) and non-`hev1` HEVC streams directly from disk.
  - **Single-Pass Remux Cache (`mode: "remuxed"` / `"cached-remux"`):** For `.mkv`, `.avi`, `.ts`, incompatible audio (`ac3`, `eac3`, `dts`, `truehd`), or `hev1`-tagged HEVC, computes FNV-1a key from `path|size|mtime`, copies video bit-for-bit (`-c:v copy`, adding `-tag:v hvc1` for HEVC), copies `aac`/`mp3`/`alac` or transcodes audio to stereo `aac -b:a 192k`, strips embedded subtitle/data streams (`-sn -dn`), and writes `<AppCache>/video-cache/<hash>.mp4` in a **single disk pass** (no `-movflags +faststart` second rewrite; `video_server.rs` serves `moov` byte-ranges directly).
- **Decoupled Frame-Accurate UI (`SyncPage.tsx`):**
  - `LiveTimeReadout` and `LiveSubtitleOverlay` subscribe via refs to `requestVideoFrameCallback` / `timeupdate` / `seeked` (`publishTimeMs`) while `CueListCard` (`React.memo`) only updates when `activeCueIndex`, `selectedIndex`, or `shiftedCues` changes — preventing 24–60 Hz re-renders of 1,500 cue buttons during 4K playback.
  - Supports global ms offset, align-to-cue (`all` and `From cue #N onward`), `±5s`, `±42ms` (`±1f`), playback speed (`0.5x`, `1x`, `1.5x`), `Prev cue` / `Next cue`, and `Batch Shift` (`Whole file` / `Sections`) on a persistent `keepMounted` tab panel.
- **Important Removal Note:** An experimental **`Fast Sync Proxy (720p)`** feature (`prepare_fast_sync_proxy` / `run_proxy_encode`) was implemented briefly in `v0.2.1` and **intentionally removed** in `93083f2` because full-length 4K 10-bit software/proxy transcoding took minutes, left large temp files (`~1 GB`), and risked stalled background `ffmpeg` jobs. Do **not** re-add `720p` full-file transcoding; pursue embedded `libmpv` instead (Section 5).

### D. Tools, Jobs & Settings (`ToolPages.tsx`, `JobsPages.tsx`, `SettingsPage.tsx`, `storage.ts`)
- Standalone tools: **Convert**, **Clean**, **Merge**, **Convert to UTF-8** with optional auto-save across all tools (`autoSaveAllTools`).
- AppData storage under Tauri `BaseDirectory.AppData` (`settings.json`, `jobs.json`, `jobs/<jobId>/`), mirror-backed in `localStorage`.
- Native folder opening via `open_folder_in_file_manager` (`open` on macOS, `explorer` `spawn()` on Windows, `xdg-open` on Linux) and OS-aware UI labels (`fileManagerLabel()` -> **Explorer** on Windows / **Finder** on macOS).
- Settings diagnostics: `check_ffmpeg`, `get_video_cache_stats`, `clear_video_cache`, provider credential inputs (`opensubtitlesApiKey`, username/password, `subdlApiKey`, `subsourceApiKey`, `tmdbToken`), and default auto-fetch language selection.

---

## 3. Architecture & Critical Rules for Agents

### Directory Map

```text
caption-workbench-desktop/
├── AGENTS.md / CLAUDE.md                 # Primary desktop agent instructions
├── ai-agents/                            # README.md, ARCHITECTURE.md, OS_BUILD_AND_SETUP.md, ROADMAP_AND_TODO.md
├── .agents/skills/caption-workbench-desktop/SKILL.md
├── .claude/skills/caption-workbench-desktop -> ../../.agents/skills/caption-workbench-desktop
├── .github/workflows/release.yml         # Multi-OS release CI (Windows .exe/.msi + macOS .dmg)
├── package.json                          # Script: dev, dev:desktop, build:desktop, test, types:check, tauri
├── vite.desktop.config.ts                # Vite root: src/desktop, dev: 127.0.0.1:1420, outDir: dist-desktop
├── vitest.config.ts                      # Vitest: src/**/*.test.ts
├── tsconfig.json                         # Strict TS with @/* -> ./src/*
├── src/
│   ├── server/subtitles/                 # Pure TS engine (cue.ts, encoding.ts, parse.ts, write.ts, tools.ts, subtitles.test.ts)
│   ├── client/                           # Shared Base UI primitives (components/ui/), reusable widgets, format.ts, styles/app.css
│   └── desktop/                          # Tauri React 19 SPA (App.tsx, runner.ts, storage.ts, storage.test.ts, languages.ts, components/, pages/)
└── src-tauri/
    ├── Cargo.toml / tauri.conf.json / capabilities/default.json / icons/
    └── src/                              # lib.rs, video_server.rs, fingerprint.rs, providers.rs, main.rs
```

### Non-Negotiable Technical Constraints
1. **CSS & Tailwind v4 Scanning (`src/desktop/desktop.css`):**
   - `vite.desktop.config.ts` sets `root: src/desktop`, so Tailwind v4 **requires** `@source "../client";` and `@source ".";` in `src/desktop/desktop.css`. After `pnpm build:desktop`, verify `dist-desktop/assets/*.css` is ~70+ KB (`76.38 kB` / `76,375 bytes` currently).
2. **Base UI & Theme Tokens (`src/client/styles/app.css`, `src/client/components/ui/tabs.tsx`):**
   - UI components are shadcn on `@base-ui/react` (`1.9.0`): use the `render` prop instead of Radix `asChild`.
   - `openseo` / `openseo-dark` tokens control light/dark colors; in `openseo-dark`, `--muted` equals `--background` (`oklch(18% 0 0)`), so `TabsList` uses `border border-border/70 ... dark:border-border dark:bg-card` and `TabsTrigger` includes `cursor-pointer` so tabs remain clearly clickable in Dark Mode.
3. **Persistent Route & Tab State (`src/desktop/App.tsx`, `src/desktop/pages/SyncPage.tsx`):**
   - Primary routes (`/fetch`, `/preset`, `/sync`, `/convert`, `/clean`, `/merge`, `/encoding`) **must stay mounted** inside `<div className="w-full">` using `hidden` + `className="hidden"` when inactive so navigation never drops open files, search results, or active edits. Dynamic views (`/`, `/jobs`, `/jobs/:id`, `/settings`) mount on demand to reflect fresh jobs/cache stats.
   - `SyncPage` accepts `isActive` and pauses `<video>` playback when hidden or switched to `Batch Shift`; both internal `TabsContent` panels pass `keepMounted`.
4. **Tauri Window & Drag-and-Drop (`src-tauri/tauri.conf.json`):**
   - Keep `"dragDropEnabled": false` so HTML5 `onDrop` continues working on `FileDrop`.
5. **Rust Subprocess, Cache & Windows Safety (`src-tauri/src/lib.rs`):**
   - **macOS GUI `PATH`:** Finder `.app` launches omit Homebrew `PATH`; keep explicit lookup in `find_binary()` (`/opt/homebrew/bin`, `/usr/local/bin`, `/usr/bin`) and Windows locations (`exe_dir`, `exe_dir\ffmpeg`, `%LOCALAPPDATA%\Microsoft\WinGet\Links`, `%USERPROFILE%\scoop\shims`, `C:\ProgramData\chocolatey\bin`, `C:\ffmpeg\bin`, `C:\Program Files\ffmpeg\bin`) before `PATH`.
   - **Windows Silent Subprocesses:** Always construct `Command` for `ffmpeg`/`ffprobe` via `command_hidden()` (`CREATE_NO_WINDOW = 0x08000000`) to avoid flashing CMD windows.
   - **Windows Explorer Launch:** Keep `Command::new("explorer")...spawn()` in `open_folder_in_file_manager` because `explorer.exe` returns exit code `1` even on success.
   - **Duplicate Job Guard & Temp Protection:** Keep `ActiveVideoJobs` (`remux:<key>`) locking concurrent remux runs and `is_temp_cache_file()` skipping `.tmp.` files in `get_video_cache_stats` and `clear_video_cache` so running `ffmpeg` writes are never unlinked mid-stream.
   - **Windows Filename Sanitization:** Keep `sanitize_fs_component` (`/\:*?"<>|`, control chars, trailing dots/spaces) in `save_files_to_dir`.
6. **Subtitle Engine Purity (`src/server/subtitles/`):**
   - Zero Node, Cloudflare, Tauri, or browser-DOM imports allowed inside `src/server/subtitles/`.

---

## 4. Build, Test & Cross-OS CI/CD Workflow

### Local Verification & Build Commands

```sh
cd /Users/ammar/caption-workbench-desktop
pnpm install --frozen-lockfile
pnpm test                                       # Vitest unit tests (src/**/*.test.ts)
pnpm types:check                                # TypeScript (tsc --noEmit)
pnpm build:desktop                              # Frontend bundle -> dist-desktop/
cargo test --manifest-path src-tauri/Cargo.toml # Rust unit tests
pnpm tauri dev                                  # Hot-reload desktop app
pnpm tauri build                                # Release bundle for host OS
pnpm tauri build --target aarch64-apple-darwin  # Apple Silicon .app + .dmg
```

### Multi-OS GitHub Actions Workflow (`.github/workflows/release.yml`)
- Runs automatically on **`push` tags `v*`** and `workflow_dispatch` (once pushed to a GitHub remote).
- Builds 3 matrix targets (`fail-fast: false`):
  - `windows-x64` on `windows-latest` -> `*.exe` (NSIS) & `*.msi`
  - `macos-arm64` on `macos-latest` (`--target aarch64-apple-darwin`) -> `*_aarch64.dmg`
  - `macos-x64` on `macos-latest` (`--target x86_64-apple-darwin`) -> `*_x64.dmg`
- Runs `pnpm install --frozen-lockfile`, `pnpm test && pnpm types:check`, `cargo test --manifest-path src-tauri/Cargo.toml`, `tauri-apps/tauri-action@v0` (Draft Release `v__VERSION__`), and `actions/upload-artifact@v4`.
- **Important Git Setup Note:** `/Users/ammar/caption-workbench-desktop` currently has **no `origin` remote**. Before tagging/building on GitHub, create a dedicated repository (e.g., `ammarhamido/caption-workbench-desktop`) and add `origin` (`git remote add origin ...` or `gh repo create`) so releases stay isolated from the web repo (`ammarhamido/caption-workbench`).

---

## 5. Known Tradeoffs & Agreed Next Roadmap

### Current Limitation
- While MP4/MOV direct streaming is instant and `prepare_video_preview` remuxes in a single disk pass, multi-GB **`4K x265 10-bit MKV`** files still take ~15–20 seconds on first open to copy the video stream into `video-cache/*.mp4`, consume cache disk space, rely on external `ffmpeg`/`ffprobe` (`brew install ffmpeg` / `winget install Gyan.FFmpeg`), and depend on WebView's `<video>` decoder (seeking long-GOP `x265` on Windows without HEVC hardware extensions can lag).

### Agreed Next Roadmap (from `ai-agents/ROADMAP_AND_TODO.md`)
1. **Primary Major Milestone — Embedded `libmpv` Engine in `Sync & 4K`:**
   - Replace WebView `<video>` inside `Sync & 4K` with embedded **`libmpv`** rendering directly inside the interface (preserving exact 4K resolution and live subtitle preview during editing) -> `< 1s` open time for `4K x265 10-bit MKV`, `0 GB` video cache, instant seeking, native `HDR`/`AV1`/`AC3`/`DTS`/`TrueHD` playback (~25–40 MB bundle size tradeoff).
   - **Recommended rollout:** Prototype and verify on macOS Apple Silicon first (`brew install mpv`), then configure automated `libmpv` library bundling for both Windows (`libmpv-2.dll`) and macOS (`libmpv.2.dylib`) inside `.github/workflows/release.yml`.
2. **Other Backlog Items:**
   - Bundle `ffmpeg` & `ffprobe` if kept as fallback/track extractor.
   - Extract embedded `.srt`/`.ass` subtitle streams directly from `.mkv`/`.mp4` into **Preset** or **Sync & 4K**.
   - Inline cue timestamp/text editing, subtitle overlay customization (font size/margin/track visibility), and keyboard shortcuts (`Space`, `←/→`, `[/]`, `J/K`) in `SyncPage.tsx`.
   - Desktop tests for `src/desktop/runner.ts` (`mergePreset`, `Windows-1256`, `autoSaveDir`) and optional `tauri-plugin-updater`.

---

## 6. Verified Check Results (Observed on `2026-12-16` for `v0.2.5`)

All commands below were executed directly in `/Users/ammar/caption-workbench-desktop`:

| Check Command | Result | Details Observed |
| --- | --- | --- |
| `pnpm test` (`vitest run`) | **Passed** | `2` test files (`src/server/subtitles/subtitles.test.ts` 29 tests, `src/desktop/storage.test.ts` 1 test), **30 / 30** tests passed |
| `pnpm types:check` (`tsc --noEmit`) | **Passed** | Exit code `0` (strict TypeScript, zero Cloudflare types dependency) |
| `pnpm build:desktop` | **Passed** | Vite desktop bundle + Tailwind v4 CSS |
| `cargo test --manifest-path src-tauri/Cargo.toml` | **Passed** | **9 / 9** Rust unit tests passed, `0` failed |
| `pnpm tauri build --target aarch64-apple-darwin` | **Passed** | Built and installed `/Applications/Caption Workbench.app` (`0.2.5`) |
