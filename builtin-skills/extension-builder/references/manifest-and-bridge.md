# TauCode Extension Manifest & `postMessage` Bridge Reference

## 1. Complete `taucode-extension.json` Schema

```json
{
  "id": "publisher.extension-name",
  "name": "extension-name",
  "displayName": "Extension Display Name",
  "version": "1.0.0",
  "description": "Concise description shown in Settings -> Extensions.",
  "author": "christianvanin",
  "icon": {
    "light": "assets/icon-light.svg",
    "dark": "assets/icon-dark.svg"
  },
  "homepage": "https://example.com",
  "minTaucodeVersion": "1.0.0",
  "contributes": {
    "tabs": [
      {
        "id": "settings",
        "title": "My Extension",
        "renderType": "webview",
        "entry": "index.html",
        "fileExtensions": [".myext"],
        "singleton": true
      }
    ],
    "overlays": [
      {
        "id": "bg",
        "title": "Background Layer",
        "placement": "background",
        "entry": "background.html",
        "defaultVisible": true,
        "pointerEvents": "none"
      }
    ],
    "headerActions": [
      {
        "id": "toggle-drawer",
        "title": "Toggle Panel",
        "tooltip": "Toggle Panel (Ctrl+Alt+X)",
        "action": "overlay:drawer",
        "toggleOverlay": "drawer"
      }
    ],
    "commands": [
      {
        "id": "open-settings",
        "title": "My Extension: Open",
        "action": "tab:settings"
      }
    ],
    "settings": [],
    "skills": [],
    "mcpServers": {}
  }
}
```

### Key Manifest Rules
- **`tabs`**: If an enabled extension contributes at least one tab, TauCode automatically renders a **Settings** button on its card in `Settings -> Extensions` (preferring tab `id === "settings"`, otherwise the first tab).
- **`overlays.placement`**: Allowed values are `"background"`, `"drawer-right"`, `"drawer-left"`, `"floating"`.
- **`commands.action`**:
  - `"tab:<tabId>"` opens the extension's contributed tab.
  - `"overlay:<overlayId>"` toggles the extension's contributed overlay.
  - Any other string is forwarded to all mounted overlays of the extension as `{ type: "taucode:command", payload: { commandId, action } }`.

---

## 2. `postMessage` Protocol Reference

### Extension -> TauCode Host

| Message `type` | Payload | Effect |
| :--- | :--- | :--- |
| `taucode:ready` | *(none)* | Handshake; host replies with `taucode:init`. |
| `taucode:storageGet` | `{ requestId, key }` | Reads per-extension JSON value from storage; host replies with `taucode:storageValue`. |
| `taucode:storageSet` | `{ key, value }` | Persists per-extension JSON value in storage. |
| `taucode:broadcast` | `{ data }` | Broadcasts `{ type: "taucode:message", payload: { fromOverlayId, data } }` to all other mounted tabs and overlays of the same extension. |
| `taucode:setBackgroundActive` | `{ active: boolean, overlayId?: string }` | Toggles `html[data-ext-bg-active="true"]` and transparent terminal/editor surfaces. |
| `taucode:setCssVars` | `{ vars: Record<string, string> }` | Applies safe `--*` CSS variables to `document.documentElement` (auto-cleaned when disabled). |
| `taucode:clearCssVars` | *(none)* | Removes all CSS variables previously set by this extension. |
| `taucode:setThemeMode` | `{ mode: "light" \| "dark" \| "system" }` | Switches TauCode's global light/dark theme (syncing Monaco, UI, and Antigravity). |
| `taucode:toggleOverlay` | `{ overlayId }` | Toggles visibility of an overlay belonging to this extension. |
| `taucode:setOverlayVisible` | `{ overlayId, visible }` | Explicitly shows or hides an overlay belonging to this extension. |
| `taucode:openFile` | `{ path, line?, pin?, customTitle? }` | Opens a file in Monaco Editor (available in `ExtensionTabHost`). |
| `taucode:runTerminal` | `{ command, cwd?, title? }` | Executes a command in TauCode's integrated terminal (available in `ExtensionTabHost`). |
| `taucode:closeCurrentTab` | *(none)* | Closes the active extension tab. |

### TauCode Host -> Extension

| Message `type` | Payload | When Sent |
| :--- | :--- | :--- |
| `taucode:init` | `{ extensionId, tabId/overlayId, theme, workspaceRoot, filePath? }` | After `taucode:ready` or iframe load. |
| `taucode:themeChanged` | `{ theme: "light" \| "dark" }` | Whenever TauCode switches light/dark mode. |
| `taucode:layoutChanged` | `{ width, height, headerHeight, contentRect }` | On window or panel resize (background overlays). |
| `taucode:storageValue` | `{ requestId, key, value }` | Response to `taucode:storageGet`. |
| `taucode:message` | `{ fromOverlayId, data }` | Broadcast from another tab/overlay of the same extension. |
| `taucode:command` | `{ commandId, action }` | When a custom command is triggered from Command Palette or header action. |
