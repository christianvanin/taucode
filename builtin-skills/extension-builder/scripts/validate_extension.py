#!/usr/bin/env python3
# -*- coding: utf-8 -*-

# Copyright (c) 2026 christianvanin
# Licensed under the GNU GPLv3 (see LICENSE).

"""Deterministic validator for TauCode IDE extensions (manifest + CSP checks)."""

import argparse
import json
import re
import sys
from pathlib import Path

VALID_PLACEMENTS = {"background", "drawer-right", "drawer-left", "floating"}
VALID_CONTEXT_TARGETS = {"file", "dir", "any"}
INLINE_SCRIPT_RE = re.compile(r"<script(?![^>]*\bsrc\s*=)[^>]*>[\s\S]*?</script>", re.IGNORECASE)


def check_html_csp(html_path: Path, errors: list[str]) -> None:
    content = html_path.read_text(encoding="utf-8", errors="replace")
    for match in INLINE_SCRIPT_RE.finditer(content):
        body = re.sub(r"^<script[^>]*>|</script>$", "", match.group(0), flags=re.IGNORECASE).strip()
        if body:
            errors.append(
                f"CSP violation in {html_path.name}: inline <script> block detected. "
                "Move JavaScript into an external .js file loaded via <script src=\"...\"></script>."
            )
            break


def validate_extension(ext_dir: Path) -> int:
    errors: list[str] = []
    warnings: list[str] = []

    manifest_path = ext_dir / "taucode-extension.json"
    if not manifest_path.exists():
        print(f"ERROR: Missing taucode-extension.json in {ext_dir}", file=sys.stderr)
        return 1

    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"ERROR: Invalid JSON in taucode-extension.json: {exc}", file=sys.stderr)
        return 1

    for req in ("id", "name", "version"):
        if not isinstance(manifest.get(req), str) or not manifest[req].strip():
            errors.append(f"Missing or invalid required field '{req}'.")

    icon = manifest.get("icon")
    if isinstance(icon, str):
        if not (ext_dir / icon).exists():
            errors.append(f"Missing icon file: {icon}")
    elif isinstance(icon, dict):
        for k in ("light", "dark"):
            if icon.get(k) and not (ext_dir / icon[k]).exists():
                errors.append(f"Missing icon.{k} file: {icon[k]}")

    contributes = manifest.get("contributes") or {}
    if not isinstance(contributes, dict):
        errors.append("'contributes' must be a JSON object.")
        contributes = {}

    for tab in contributes.get("tabs", []):
        entry = tab.get("entry") or "index.html"
        if not entry.startswith(("http://", "https://")):
            p = ext_dir / entry
            if not p.exists():
                errors.append(f"Tab '{tab.get('id')}' entry file not found: {entry}")
            elif p.suffix.lower() in {".html", ".htm"}:
                check_html_csp(p, errors)

    for overlay in contributes.get("overlays", []):
        placement = overlay.get("placement")
        if placement not in VALID_PLACEMENTS:
            errors.append(
                f"Overlay '{overlay.get('id')}' has invalid placement '{placement}'. "
                f"Expected one of: {sorted(VALID_PLACEMENTS)}"
            )
        entry = overlay.get("entry")
        if not entry:
            errors.append(f"Overlay '{overlay.get('id')}' is missing 'entry'.")
        elif not entry.startswith(("http://", "https://")):
            p = ext_dir / entry
            if not p.exists():
                errors.append(f"Overlay '{overlay.get('id')}' entry file not found: {entry}")
            elif p.suffix.lower() in {".html", ".htm"}:
                check_html_csp(p, errors)

    for ctx_item in contributes.get("contextMenus", []):
        if not isinstance(ctx_item, dict):
            errors.append("Invalid entry in contributes.contextMenus: expected object.")
            continue
        for req_field in ("id", "title", "action"):
            if not isinstance(ctx_item.get(req_field), str) or not ctx_item[req_field].strip():
                errors.append(
                    f"contextMenus entry '{ctx_item.get('id')}' is missing required string '{req_field}'."
                )
        target = ctx_item.get("target")
        if target is not None and target not in VALID_CONTEXT_TARGETS:
            errors.append(
                f"contextMenus entry '{ctx_item.get('id')}' has invalid target '{target}'. "
                f"Expected one of: {sorted(VALID_CONTEXT_TARGETS)}"
            )

    if (
        not contributes.get("tabs")
        and not contributes.get("overlays")
        and not contributes.get("skills")
        and not contributes.get("contextMenus")
    ):
        warnings.append("Extension declares no tabs, overlays, contextMenus, or skills.")

    for w in warnings:
        print(f"WARN: {w}")
    for e in errors:
        print(f"ERROR: {e}", file=sys.stderr)

    if errors:
        print(f"Validation FAILED with {len(errors)} error(s).", file=sys.stderr)
        return 1

    print(f"Validation PASSED for '{manifest.get('id')}' ({ext_dir}).")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate a TauCode IDE extension directory.")
    parser.add_argument("path", nargs="?", default=".", help="Path to extension directory")
    return validate_extension(Path(parser.parse_args().path).resolve())


if __name__ == "__main__":
    sys.exit(main())
