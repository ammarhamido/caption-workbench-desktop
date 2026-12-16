---
name: caption-workbench-desktop
description: Develop, debug, and build the offline Tauri v2 desktop edition of Caption Workbench across macOS (Apple Silicon & Intel), Windows (.exe), and Linux. Read before editing src/desktop/, src-tauri/, or vite.desktop.config.ts.
---

# Caption Workbench Desktop (Tauri v2)

Before making any desktop or subtitle engine changes, read the full handoff folder at `ai-agents/` (and the root `handoff.md` snapshot for `v0.2.5`):

1. `ai-agents/README.md` — directory map, commands, and critical gotchas (Tailwind `@source`, router isolation, `dragDropEnabled`, macOS GUI `PATH`).
2. `ai-agents/ARCHITECTURE.md` — how `src/server/subtitles/`, `src/desktop/` (customizable presets, `ColorField`, reactive `Fetch` binding), and `src-tauri/src/` (`lib.rs`, `video_server.rs` localhost HTTP Range streaming, `fingerprint.rs`, `providers.rs`) fit together.
3. `ai-agents/OS_BUILD_AND_SETUP.md` — prerequisites and build steps for macOS, Windows (`.exe`), Linux, and GitHub Actions (`.github/workflows/release.yml`).
4. `ai-agents/ROADMAP_AND_TODO.md` — completed milestones and backlog for future improvements (`ffmpeg` sidecar bundling, MKV subtitle track extraction, `libmpv`).

## Non-Negotiable Rules

- Never import legacy web router modules or `cloudflare:workers` — this repository is standalone Tauri v2 desktop (`src/desktop/`, `src/server/subtitles/`, `src/client/`, `src-tauri/`).
- Keep `@source "../client";` and `@source ".";` in `src/desktop/desktop.css`.
- Always run `pnpm test && pnpm types:check && pnpm build:desktop && cargo test --manifest-path src-tauri/Cargo.toml` after edits, and verify `dist-desktop/assets/*.css` includes the full component styles (~70+ KB).
