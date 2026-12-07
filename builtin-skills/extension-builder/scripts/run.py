#!/usr/bin/env python3
# -*- coding: utf-8 -*-

# Copyright (c) 2026 christianvanin
# Licensed under the GNU GPLv3 (see LICENSE).

"""Unified CLI entry point for the extension-builder skill."""

import subprocess
import sys
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent


def main() -> int:
    if len(sys.argv) < 2 or sys.argv[1] not in {"init", "validate"}:
        print("Usage: python scripts/run.py <init|validate> [args...]")
        return 1

    cmd = sys.argv[1]
    target = SCRIPTS_DIR / ("init_extension.py" if cmd == "init" else "validate_extension.py")
    return subprocess.call([sys.executable, str(target), *sys.argv[2:]])


if __name__ == "__main__":
    sys.exit(main())
