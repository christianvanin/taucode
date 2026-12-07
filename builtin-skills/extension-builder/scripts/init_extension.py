#!/usr/bin/env python3
# -*- coding: utf-8 -*-

# Copyright (c) 2026 christianvanin
# Licensed under the GNU GPLv3 (see LICENSE).

"""Deterministic scaffolder for TauCode IDE extensions."""

import argparse
import json
import os
import re
import shutil
import sys
from pathlib import Path

ICON_LIGHT = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#18181b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
  <rect x="3" y="4" width="18" height="16" rx="3" />
  <path d="M8 9h8M8 13h5" />
</svg>
"""

ICON_DARK = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#f4f4f5" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
  <rect x="3" y="4" width="18" height="16" rx="3" />
  <path d="M8 9h8M8 13h5" />
</svg>
"""

TAB_HTML = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>{display_name}</title>
  <style>
    :root {{ --bg: #111114; --card: #1c1c22; --fg: #f4f4f6; --muted: #9a9aa6; --border: rgba(255,255,255,0.1); --accent: #7c8cff; }}
    body.light {{ --bg: #f8f9fb; --card: #ffffff; --fg: #18181b; --muted: #64748b; --border: rgba(0,0,0,0.1); --accent: #4f46e5; }}
    * {{ box-sizing: border-box; }}
    html, body {{ margin: 0; padding: 0; height: 100%; background: var(--bg); color: var(--fg); font-family: system-ui, sans-serif; font-size: 13px; }}
    .wrap {{ max-width: 960px; margin: 0 auto; padding: 20px; }}
    .card {{ border: 1px solid var(--border); background: var(--card); border-radius: 10px; padding: 16px; }}
    p {{ color: var(--muted); margin: 6px 0 0; }}
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <strong id="title">{display_name}</strong>
      <p id="status">Connecting to TauCode host...</p>
    </div>
  </div>
  <script src="app.js"></script>
</body>
</html>
"""

TAB_JS = """(() => {
  'use strict';
  const statusEl = document.getElementById('status');

  function applyTheme(mode) {
    document.body.classList.toggle('light', mode === 'light');
  }

  window.addEventListener('message', (event) => {
    if (!event.data || typeof event.data !== 'object') return;
    const { type, payload } = event.data;
    if (type === 'taucode:init') {
      applyTheme(payload?.theme);
      if (statusEl) {
        statusEl.textContent = `Connected (${payload?.extensionId || 'extension'}) — workspace: ${payload?.workspaceRoot || 'none'}`;
      }
    } else if (type === 'taucode:themeChanged') {
      applyTheme(payload?.theme);
    }
  });

  const params = new URLSearchParams(window.location.search);
  applyTheme(params.get('theme') || 'dark');
  window.parent.postMessage({ type: 'taucode:ready' }, '*');
})();
"""

BG_HTML = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>{display_name} Background</title>
  <style>
    html, body {{ margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: transparent; }}
    canvas {{ display: block; width: 100%; height: 100%; }}
  </style>
</head>
<body>
  <canvas id="bg"></canvas>
  <script src="background.js"></script>
</body>
</html>
"""

BG_JS = """(() => {
  'use strict';
  const canvas = document.getElementById('bg');
  const ctx = canvas.getContext('2d');

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  window.addEventListener('message', (event) => {
    if (!event.data || typeof event.data !== 'object') return;
    if (event.data.type === 'taucode:init') {
      window.parent.postMessage({ type: 'taucode:setBackgroundActive', payload: { active: true } }, '*');
    }
  });

  window.addEventListener('resize', resize);
  resize();
  window.parent.postMessage({ type: 'taucode:ready' }, '*');
})();
"""


def validate_ext_id(ext_id: str) -> bool:
    return bool(re.match(r"^[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*$", ext_id))


def scaffold(args: argparse.Namespace) -> int:
    ext_id = args.id.strip().lower()
    if not validate_ext_id(ext_id):
        print(f"ERROR: Invalid extension id '{ext_id}'. Expected 'publisher.extension-name' (kebab-case).", file=sys.stderr)
        return 1

    short_name = ext_id.split(".", 1)[1]
    display_name = args.display_name or short_name.replace("-", " ").title()
    out_dir = Path(args.output).resolve() if args.output else (Path.cwd() / short_name)

    if out_dir.exists() and not args.force:
        print(f"ERROR: Target directory already exists: {out_dir} (pass --force to overwrite)", file=sys.stderr)
        return 1

    (out_dir / "assets").mkdir(parents=True, exist_ok=True)
    (out_dir / "assets" / "icon-light.svg").write_text(ICON_LIGHT, encoding="utf-8")
    (out_dir / "assets" / "icon-dark.svg").write_text(ICON_DARK, encoding="utf-8")

    contributes: dict = {
        "tabs": [
            {
                "id": "settings",
                "title": display_name,
                "renderType": "webview",
                "entry": "index.html",
                "singleton": True,
            }
        ],
        "commands": [
            {
                "id": "open-settings",
                "title": f"{display_name}: Open",
                "action": "tab:settings",
            }
        ],
    }

    (out_dir / "index.html").write_text(TAB_HTML.format(display_name=display_name), encoding="utf-8")
    (out_dir / "app.js").write_text(TAB_JS, encoding="utf-8")

    if args.template == "background":
        contributes["overlays"] = [
            {
                "id": "background",
                "title": f"{display_name} Background",
                "placement": "background",
                "entry": "background.html",
                "defaultVisible": True,
                "pointerEvents": "none",
            }
        ]
        (out_dir / "background.html").write_text(BG_HTML.format(display_name=display_name), encoding="utf-8")
        (out_dir / "background.js").write_text(BG_JS, encoding="utf-8")

    manifest = {
        "id": ext_id,
        "name": short_name,
        "displayName": display_name,
        "version": "1.0.0",
        "description": args.description or f"{display_name} extension for TauCode IDE.",
        "author": args.author or "christianvanin",
        "icon": {
            "light": "assets/icon-light.svg",
            "dark": "assets/icon-dark.svg",
        },
        "minTaucodeVersion": "1.0.0",
        "contributes": contributes,
    }

    (out_dir / "taucode-extension.json").write_text(
        json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
    )

    print(f"Scaffolded extension '{ext_id}' at: {out_dir}")

    if args.install:
        install_dir = Path.home() / ".taucode" / "extensions" / ext_id
        if install_dir.exists():
            shutil.rmtree(install_dir)
        shutil.copytree(out_dir, install_dir)
        print(f"Installed extension to: {install_dir}")

    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Scaffold a new TauCode IDE extension.")
    parser.add_argument("id", help="Extension ID in 'publisher.extension-name' format")
    parser.add_argument("--display-name", dest="display_name", default="", help="Display name")
    parser.add_argument("--description", default="", help="Short extension description")
    parser.add_argument("--author", default="christianvanin", help="Extension author")
    parser.add_argument("--template", choices=["tab", "background"], default="tab", help="Extension template")
    parser.add_argument("--output", default="", help="Output directory path")
    parser.add_argument("--install", action="store_true", help="Also copy to ~/.taucode/extensions/<id>")
    parser.add_argument("--force", action="store_true", help="Overwrite existing output directory")
    return scaffold(parser.parse_args())


if __name__ == "__main__":
    sys.exit(main())
