# Licensing & Third-Party Notices

TauCode is released as free and open-source software under the **GNU General Public License v3.0 (GPLv3)** by **christianvanin**, while maintaining full compliance with the upstream **Apache License, Version 2.0** from **Crynta**.

---

## Main License (GNU GPLv3)

This project is licensed under the [GNU General Public License v3.0 (GPLv3)](../LICENSE).

- **Open Source Use:** You are free to use, modify, and distribute this project under the terms of the GPLv3. Any distributed derivative work must also be released under the GPLv3 with full source code.
- **Commercial / Proprietary Licensing:** Commercial or proprietary licenses to monetize this project outside the terms of the GPLv3 are **not currently granted**.

---

## Upstream Attribution (Apache License 2.0)

TauCode is a derivative work based on original code by **Crynta** ([crynta/terax-ai](https://github.com/crynta/terax-ai)), licensed under the **Apache License, Version 2.0**.

- The complete, unmodified upstream license and copyright notice (`Copyright 2026 Crynta`) are preserved in [LICENSE-CRYNTA.txt](../LICENSE-CRYNTA.txt) in the repository root.
- GPLv3 is compatible with the Apache License 2.0 as a downstream license when all Apache 2.0 attribution and notice requirements (Section 4) are satisfied.

---

## Source File Copyright Headers (Apache 2.0 Section 4b)

To comply with Apache License 2.0 Section 4(b) ("cause any modified files to carry prominent notices stating that You changed the files"), source files in this repository follow three conventions:

1. **Untouched upstream Crynta files:** Original upstream files and headers are kept intact without modification.
2. **Modified upstream Crynta files:** Carry a prominent modification notice at the top of the file using the language's comment syntax:
   ```text
   Copyright 2026 Crynta
   Modified in 2026 by christianvanin
   ```
3. **New files created from scratch by `christianvanin`:** Carry the GPLv3 header at the top of the file:
   ```text
   Copyright (c) 2026 christianvanin
   Licensed under the GNU GPLv3 (see LICENSE).
   ```

> [!NOTE]
> Headers are always placed below shebang lines (`#!/usr/bin/env ...`) and language/framework directives (`"use client"`, `"use strict"`, `@charset`, `# -*- coding: ... -*-`, `/// <reference ... />`).

---

## Package Manifests & Metadata

All project manifests declare the SPDX identifier `GPL-3.0-only`:

- [`package.json`](../package.json): `"license": "GPL-3.0-only"`, `"author": "christianvanin"`
- [`src-tauri/Cargo.toml`](../src-tauri/Cargo.toml): `license = "GPL-3.0-only"`, `authors = ["christianvanin", "crynta"]`
- [`src-tauri/tauri.conf.json`](../src-tauri/tauri.conf.json): `"license": "GPL-3.0-only"`, `"publisher": "christianvanin"`, `"copyright": "Copyright (c) 2026 christianvanin (upstream: Copyright 2026 Crynta)"`
