<div align="center">
  <img src="docs/assets/images/logo.png" alt="TauCode" width="92" height="92" />
  <h1>TauCode</h1>
  <p>
    Desktop code editor built with Tauri 2, Rust, and Monaco — using the OS native webview instead of bundling Chromium.
  </p>
  <p>
    <a href="https://github.com/christianvanin/taucode/releases">Releases</a>
    ·
    <a href="docs/README.md">Documentation</a>
    ·
    <a href="LICENSE">License</a>
  </p>
</div>

<p align="center">
  <img src="docs/assets/images/image.png" alt="TauCode workspace preview" width="100%" />
</p>

## Why TauCode

Electron-based IDEs bundle a full Chromium instance per app, which slows down cold startup and keeps memory high. On Windows with an open workspace, the official Antigravity IDE sits around **1.58 GB private memory (~2.24 GB working set)** across 14 processes. TauCode runs on [Tauri 2](https://tauri.app) and a native Rust backend (`WebView2` on Windows, `WebKit` on macOS and Linux) — it starts up noticeably faster, uses **~62 MB** for the Rust core, and sits around **870 MB private (~1.21 GB working set)** for the full app with WebView2 and an active terminal, roughly **45% less RAM** in practice.

Originally forked from [crynta/terax-ai](https://github.com/crynta/terax-ai).

---

## What is included

**Monaco Editor & Language Servers**
- Monaco Editor 0.56 wired to a native Rust LSP bridge (`src-tauri/src/modules/lsp`): diagnostics, autocomplete, hover types, go-to-definition, references, rename (`F2`), code actions, and formatting.
- Built-in LSP manager in Settings with one-click downloads for `rust-analyzer`, `ruff`, `zls`, `clangd`, `lua-language-server`, and npm-based servers (`typescript-language-server`, `pyright`, `vscode-langservers-extracted`, `yaml-language-server`, `bash-language-server`, `intelephense`, `svelte-language-server`, `vue-language-server`) across Windows, macOS (`x86_64` and Apple Silicon), and Linux (`x86_64` and `aarch64`), plus system `PATH` detection for `gopls`, `ruby-lsp`, and `sourcekit-lsp`.
- External formatter integration (`prettier`, `biome`, `rustfmt`).

**Spaces, Multi-Pane Layout & WSL (Windows)**
- **Spaces** let you keep independent sets of open tabs, split layouts, and workspace roots in one window and switch between them instantly.
- Recursive horizontal and vertical pane splitting and dockable side panels.
- **First-class WSL support on Windows**: list installed distros, open workspaces directly inside a WSL distro, browse/search/grep files over `\\wsl.localhost`, run Git commands via `wsl.exe`, launch PTY terminals in your WSL login shell, and map paths automatically for the Antigravity runtime (note: LSP server spawning in WSL workspaces is not supported yet).

**Integrated PTY Terminal**
- Backed by `portable-pty` in Rust and `xterm.js` in the frontend, supporting multiple concurrent shells and split terminal tabs.

**Local Antigravity AI Runtime**
- Isolated `taucode-antigravity` runtime managed locally in the app directory — side-panel pair programming, terminal execution, built-in skills, and MCP server support without polluting your global environment.

**Built-in Viewers & Git**
- **Source Control & Git Graph**: visual commit history, branch navigation, and side-by-side diffs.
- **Viewers**: Markdown with KaTeX math, SVG, PDF, an embedded localhost web preview, and an interactive 3D inspector for `.gltf`, `.glb`, and `.obj` models.

**Sandboxed Extensions**
- Extensions declared via `taucode-extension.json` run inside sandboxed iframes over typed IPC, supporting custom editors, file-type associations, panels, and command palette actions.

---

## Build from source

### Prerequisites

- **Rust** (stable): [rustup.rs](https://rustup.rs)
- **Node.js** >= 22 and **pnpm** (`npm install -g pnpm`)
- **Platform dependencies**:
  - **Windows**: Microsoft Visual C++ Build Tools (and WebView2, preinstalled on Windows 10/11)
  - **macOS**: Xcode Command Line Tools (`xcode-select --install`)
  - **Linux (Debian/Ubuntu)**:
    ```bash
    sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libgtk-3-dev libsoup-3.0-dev
    ```

### Run in development

```bash
git clone https://github.com/christianvanin/taucode.git
cd taucode
pnpm install
pnpm dev
```

### Typecheck & build

```bash
pnpm check-types
cargo check --manifest-path src-tauri/Cargo.toml

# Production bundle & OS installer (.exe/.msi, .dmg, .deb/.AppImage)
pnpm build
pnpm tauri build
```

Installers are output to `src-tauri/target/release/bundle/`.

---

## Project layout

```text
src/
├── app/                # Main shell, layout, and window chrome
├── modules/
│   ├── editor/         # Monaco editor, document lifecycle, LSP adapter
│   ├── lsp/            # LSP client, transport, session manager, presets
│   ├── terminal/       # xterm.js terminal UI
│   ├── spaces/         # Multi-workspace spaces and state
│   ├── antigravity/    # AI side panel and runtime bridge
│   ├── source-control/ # Git status, staging, diffs
│   ├── git-history/    # Commit graph and branch viewer
│   ├── model3d/        # .gltf / .glb / .obj 3D viewer
│   └── extensions/     # Extension host and IPC
└── settings/           # Settings window

src-tauri/src/
├── modules/
│   ├── lsp/            # Process spawning, framing, RSS watchdog, downloader
│   ├── pty/            # portable-pty sessions
│   ├── fs/             # Filesystem & WSL bridge
│   ├── git/            # Git CLI wrappers
│   └── antigravity.rs  # Isolated AI runtime lifecycle
└── lib.rs              # Tauri command registration

docs/                   # Architecture notes and extension specs
```

---

## Documentation

- [Architecture Overview](docs/README.md)
- [LSP and Editor Bridge](docs/architecture/lsp-and-editor.md)
- [Spaces and Terminal](docs/architecture/spaces-and-terminal.md)
- [Extension System](docs/extensions/README.md) · [Manifest Reference](docs/extensions/manifest-reference.md)
- [Licensing & Third-Party Notices](docs/licensing.md)

---

## License

This project is licensed under the [GNU General Public License v3.0 (GPLv3)](LICENSE).

- **Open Source Use:** You are free to use, modify, and distribute this project under the terms of the GPLv3. Any distributed derivative work must also be released under the GPLv3 with full source code.
- **Commercial / Proprietary Licensing:** Commercial or proprietary licenses to monetize this project outside the terms of the GPLv3 are **not currently granted**.

### Third-Party Notices
This project is a derivative work based on original code by **Crynta**, licensed under the Apache License, Version 2.0. See [LICENSE-CRYNTA.txt](LICENSE-CRYNTA.txt) for the full upstream license and copyright notice.
