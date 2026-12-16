# Cross-OS Setup & Build Guide

This project builds natively on **macOS**, **Windows**, and **Linux** using Tauri v2.

---

## 1. macOS (Apple Silicon & Intel)

### Prerequisites
- Xcode Command Line Tools:
  ```sh
  xcode-select --install
  ```
- Node.js 22+, pnpm 10+, Rust (`rustc` + `cargo`), and `ffmpeg` (includes `ffprobe` for `.mkv` 4K preview):
  ```sh
  brew install node pnpm rust ffmpeg
  ```
- If targeting **both** Apple Silicon (`aarch64-apple-darwin`) and Intel (`x86_64-apple-darwin`) via `rustup`:
  ```sh
  rustup target add aarch64-apple-darwin x86_64-apple-darwin
  ```

### Development & Release Build
```sh
pnpm install
pnpm tauri dev

# Apple Silicon build (.app and .dmg)
pnpm tauri build --target aarch64-apple-darwin

# Universal macOS build (requires both rustup targets above)
pnpm tauri build --target universal-apple-darwin
```

### Output Locations (macOS)
- `.app`: `src-tauri/target/aarch64-apple-darwin/release/bundle/macos/Caption Workbench.app`
- `.dmg`: `src-tauri/target/aarch64-apple-darwin/release/bundle/dmg/Caption Workbench_<version>_aarch64.dmg`

Install locally:
```sh
rm -rf "/Applications/Caption Workbench.app"
cp -R "src-tauri/target/aarch64-apple-darwin/release/bundle/macos/Caption Workbench.app" "/Applications/Caption Workbench.app"
```

### macOS Notes for Future Agents
- GUI `.app` bundles do not inherit Homebrew `PATH`. `src-tauri/src/lib.rs` searches `/opt/homebrew/bin` and `/usr/local/bin` explicitly.
- Unsigned local builds work directly on the build machine. If distributing publicly to other Macs, add Apple Developer signing + notarization (`APPLE_CERTIFICATE`, `APPLE_ID`, etc.) or document right-click → Open / `xattr -cr` for unsigned builds.

---

## 2. Windows 10 / 11 (`.exe` Installer)

> [!IMPORTANT]
> Building a Windows `.exe` (`NSIS` setup or `.msi`) must run on **Windows** (locally or via GitHub Actions `windows-latest`), because Tauri compiles native Windows binaries using the MSVC toolchain and WebView2.

### Prerequisites on Windows
1. **Microsoft C++ Build Tools** (Visual Studio 2022 Build Tools with "Desktop development with C++").
2. **Rust (`x86_64-pc-windows-msvc`):** install via `https://rustup.rs`.
3. **Node.js 22+ & pnpm:**
   ```powershell
   winget install OpenJS.NodeJS.LTS
   npm install -g pnpm
   ```
4. **WebView2 Runtime:** preinstalled on Windows 11 and modern Windows 10.
5. **FFmpeg (for `.mkv` / AC3 / DTS 4K preview):**
   ```powershell
   winget install Gyan.FFmpeg
   ```
   *(Or see `ROADMAP_AND_TODO.md` to bundle `ffmpeg.exe`/`ffprobe.exe` as Tauri `externalBin` sidecars so end-users don't need a separate install!)*

### Development & Release Build on Windows
```powershell
pnpm install
pnpm tauri dev
pnpm tauri build
```

### Output Locations (Windows)
- **`.exe` Installer (NSIS):** `src-tauri\target\release\bundle\nsis\Caption Workbench_<version>_x64-setup.exe`
- **`.msi` Installer:** `src-tauri\target\release\bundle\msi\Caption Workbench_<version>_x64_en-US.msi`

### Windows Notes for Future Agents
- `open_folder_in_file_manager` in `src-tauri/src/lib.rs` spawns `explorer` via `.spawn()` (handling Explorer's non-zero exit code) on Windows (`#[cfg(target_os = "windows")]`).
- `find_binary()` in `src-tauri/src/lib.rs` searches beside the app `.exe` (`exe_dir`, `exe_dir\ffmpeg`), `WinGet\Links`, `Scoop\shims`, `Chocolatey\bin`, `C:\ffmpeg\bin`, and `PATH` for `ffmpeg.exe` / `ffprobe.exe`, and `command_hidden()` sets `CREATE_NO_WINDOW` (`0x08000000`) so subprocesses never flash a console window on Windows.
- WebView2 supports H.264/HEVC/AV1 depending on installed system codecs; `prepare_video_preview` remuxes `.mkv` to single-pass `.mp4` (`-c:v copy`, `-c:a aac` when needed) identically on Windows. For zero-cache 4K x265/HDR playback without relying on Microsoft HEVC Video Extensions, see the `libmpv` item in `ROADMAP_AND_TODO.md`.

---

## 3. Linux (`.AppImage` / `.deb`)

### Prerequisites (Ubuntu / Debian)
```sh
sudo apt update
sudo apt install -y libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev ffmpeg
```
Install Rust (`rustup`), Node 22+, and `pnpm`, then run:
```sh
pnpm install
pnpm tauri build
```

---

## 4. Automated Multi-OS Releases (GitHub Actions)

Configured in [`.github/workflows/release.yml`](../.github/workflows/release.yml). Pushing any `v*` tag (or running `workflow_dispatch` on the default branch) builds Windows (`.exe` / `.msi`) and macOS (`aarch64` + `x64` `.dmg`) installers automatically and attaches them to a GitHub Draft Release and workflow artifacts.

For the verified `v0.2.5` snapshot and check results across suites, see [`../handoff.md`](../handoff.md).
