---
version: 1.0.0
name: extension-builder
folder: Built-in
description: >-
  Creates, scaffolds, integrates, packages, and validates modular extensions for TauCode IDE
  (dedicated tabs, animated background overlays, floating/drawer panels, header actions, commands,
  settings, themes, skills, and MCP servers).
  Use this skill WHENEVER the user asks to "create an extension", "build a TauCode extension",
  "turn this project into an extension", "add a plugin to TauCode", "crea una estensione",
  "trasforma in estensione", or "validate extension manifest".
  Do NOT use for creating Antigravity skills (use skill-builder instead) or modifying core IDE Rust/React code.
---

# TauCode Extension Builder

Operational runbook and deterministic scaffolding toolkit for building, validating, and installing native **TauCode IDE extensions** without modifying TauCode's core editor code.

---

## Prerequisites Checklist

Before scaffolding or modifying an extension, verify:
- [ ] Target extension ID follows `publisher.extension-name` (`kebab-case`, e.g., `taucode.my-tool`).
- [ ] Desired contribution points are identified (`tabs`, `overlays`, `headerActions`, `commands`, `settings`, `skills`, `mcpServers`).
- [ ] Python 3.8+ is available to run deterministic scaffolding and validation scripts.
- [ ] All JavaScript for webviews/overlays is placed in **external `.js` files** (never inline `<script>` blocks).

> **Why external `.js` files are mandatory:** TauCode serves local extension files over Tauri's `asset.localhost` protocol with a strict Content Security Policy (`script-src 'self' 'wasm-unsafe-eval'`). Any inline `<script>...</script>` block inside an HTML entry file will be silently blocked by WebView2/WebKit, resulting in a blank white panel.

---

## Step-by-Step Workflow

### Phase 1: Design & Contribution Mapping
Choose the right contribution points in `taucode-extension.json` (full schema in [manifest-and-bridge.md](references/manifest-and-bridge.md)):

| User Goal | Contribution Point | Behavior in TauCode |
| :--- | :--- | :--- |
| Dedicated UI / settings page / custom file viewer | `contributes.tabs` | Opens inside a sandboxed tab (`ExtensionTabHost`). Automatically adds a **Settings** button on the extension card in Settings -> Extensions. |
| Live animated background behind editor/terminal/panels | `contributes.overlays` (`placement: "background"`) | Mounted persistently behind the IDE (`z-index: 0`, `pointer-events: none`). Call `taucode:setBackgroundActive` to make IDE panels transparent. |
| Side drawer or floating widget | `contributes.overlays` (`drawer-right`, `drawer-left`, `floating`) | Toggled via `shortcut`, `headerActions`, or `overlay:<id>` command. |
| Toolbar icon in the top bar | `contributes.headerActions` | Renders a theme-aware icon button in `Header.tsx`. |
| Command Palette (`Ctrl+P`) entry | `contributes.commands` | Use `"action": "tab:<tabId>"`, `"overlay:<overlayId>"`, or custom action names forwarded via `taucode:command`. |
| Bundled AI skills / MCP tools | `contributes.skills` / `contributes.mcpServers` | Automatically synced into `~/.gemini/config/` on activation. |

### Phase 2: Scaffold the Extension
Run the deterministic scaffolding script to generate a valid `taucode-extension.json`, themed SVG icons (`assets/icon-light.svg`, `assets/icon-dark.svg`), HTML entry files, and CSP-safe external JS files:

```bash
# 1. Dedicated Tab extension (default)
python scripts/init_extension.py taucode.my-ext --display-name "My Extension" --template tab --output ./my-ext

# 2. Live Background + Settings Tab extension
python scripts/init_extension.py taucode.my-bg --display-name "My Background" --template background --output ./my-bg

# 3. Scaffold and install directly into ~/.taucode/extensions/<id>
python scripts/init_extension.py taucode.my-ext --display-name "My Extension" --template tab --install
```

### Phase 3: Implement UI & `postMessage` Bridge
Connect every webview/overlay to TauCode via `window.parent.postMessage` (full protocol table in [manifest-and-bridge.md](references/manifest-and-bridge.md)):

1. Send `{ type: "taucode:ready" }` on load to receive `taucode:init` (`extensionId`, `theme`, `workspaceRoot`, `filePath`).
2. Listen for `taucode:themeChanged` (`payload.theme`: `"light" | "dark"`) and `taucode:layoutChanged` (`headerHeight`, `contentRect`) so UI and backgrounds adapt seamlessly.
3. Persist extension settings with `taucode:storageGet` / `taucode:storageSet` and sync state between tabs and overlays with `taucode:broadcast`.
4. For visual/theme extensions, use `taucode:setBackgroundActive`, `taucode:setCssVars` / `taucode:clearCssVars`, and `taucode:setThemeMode`.
5. Keep scrollbars clean (`scrollbar-width: none` / `::-webkit-scrollbar { display: none }`) and avoid hardcoded colors that clash with light/dark mode.

### Phase 4: Validate Before Installing
Always run the automated validator before installing or packaging:

```bash
python scripts/validate_extension.py <extension-dir>
```

The validator checks:
- Required manifest fields (`id`, `name`, `version`) and valid JSON syntax.
- All referenced `entry` HTML files and `icon` light/dark paths exist on disk.
- Zero inline `<script>` blocks in HTML entry files (CSP compliance).
- Valid `placement` values for `contributes.overlays` and valid `action` targets.

If any error is reported, fix it and re-run `validate_extension.py` until it exits with code `0`.

### Phase 5: Install & Verify
1. Copy the extension folder into `~/.taucode/extensions/<extension-id>/` (Windows: `%USERPROFILE%\.taucode\extensions\<extension-id>\`), or package it as a `.zip`/`.tauext` archive for import via **Settings -> Extensions**.
2. Reload or restart TauCode, verify the card icon renders cleanly in **Settings -> Extensions**, enable the extension, and test its Settings tab / overlay / commands.

---

## Error Recovery & Edge Cases

- **Blank white tab or overlay:** Check DevTools console for CSP violations. Almost always caused by an inline `<script>` tag or an external CDN script blocked by `script-src 'self'`. Move all scripts to local `.js` files inside the extension directory.
- **Broken icon on `ExtensionCard`:** Ensure `icon.light` and `icon.dark` paths in `taucode-extension.json` are relative to the extension root (e.g., `assets/icon-light.svg`) and exist in the installed directory.
- **Background overlay covers or hides text:** Ensure `pointerEvents: "none"` is set on the `background` overlay and call `taucode:setBackgroundActive` (`{ active: true }`) only when a visual scene is active, and `{ active: false }` + `taucode:clearCssVars` when turned off.

---

## Output Template

When delivering a completed extension to the user, respond using this exact structure:

```markdown
### Extension Created: `<displayName>` (`<id>`)
- **Location:** `<path>` (installed to `~/.taucode/extensions/<id>/`)
- **Contributions:** `<list of tabs / overlays / commands / skills>`
- **Validation:** `validate_extension.py` passed (`0` errors)

### How to Use
1. Open **Settings -> Extensions** in TauCode and ensure `<displayName>` is enabled.
2. Click **Settings** on the extension card (or run `<Command Palette title>` via `Ctrl+P`).
```
