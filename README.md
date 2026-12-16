# Caption Workbench Desktop

Offline-first **Tauri v2** desktop application for macOS (Apple Silicon & Intel) and Windows (`.exe` / `.msi`) to fetch, convert, clean, retime, merge, and sync subtitle files against 4K video.

## Features (`v0.2.5`)

- **Customizable UTF-8 + Merge Presets:** Auto-detects `Windows-1256` (Arabic), `Windows-1251` (Russian/Ukrainian Cyrillic), `Windows-1252`, `UTF-16`, and `UTF-8`, converts Base, Merge, and optional extra subtitle files to UTF-8 SRT, and lets you create, auto-save, reset, or delete custom merge presets (`Nearest cue` or `Simple merge`, `Join lines`, `Match overlapping cues (Overlap)`, 7 palette colours + **Custom Hex** picker with per-line `<font>` wrapping, Top/Bottom placement) — defaulting to UTF-8 + Nearest Merge in Yellow (bottom) and saving all outputs into `srt-<base-name>/`.
- **4K Video Sync (`Sync & 4K`):** Streams MP4/MOV/WebM directly and remuxes MKV (lossless video stream copy via `ffmpeg` + localhost HTTP/1.1 Range server) with millisecond timing adjustments, frame stepping, partial section shifts, and live subtitle preview.
- **Automatic Subtitle Fetcher (`Fetch`):** Computes OpenSubtitles 64-bit `MovieHash` in Rust, parses release metadata, searches OpenSubtitles, SubDL, and SubSource in parallel with configurable languages and optional TMDB lookup, and applies your **active Preset** directly via **Download & Run Preset** or **Merge & Open in 4K Sync**.
- **Standalone Tools (`Tools`):** Convert formats, Batch Shift timing, Clean hearing-impaired notes/tags, Merge tracks (with `Overlap`, `Join lines`, Top/Bottom placement, and custom colours), Re-encode to UTF-8, inspect local Jobs history, and configure automatic save folders and provider API keys in Settings.

## Requirements & Setup

- **Node.js 22+**, **pnpm 10+**, **Rust stable** (`cargo`)
- **macOS:** Xcode Command Line Tools + optional `brew install ffmpeg` (for MKV / AC3 / DTS video preview)
- **Windows:** MSVC Build Tools + WebView2 (included on Windows 11) + optional `winget install Gyan.FFmpeg`

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm types:check
pnpm build:desktop
cargo test --manifest-path src-tauri/Cargo.toml
pnpm tauri dev      # Development mode
pnpm tauri build    # Build .app/.dmg or .exe/.msi
```

See [handoff.md](handoff.md), [ai-agents/README.md](ai-agents/README.md), and [ai-agents/OS_BUILD_AND_SETUP.md](ai-agents/OS_BUILD_AND_SETUP.md) for architecture details and cross-OS build instructions.
