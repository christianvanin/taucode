// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import { IS_WINDOWS } from "./platform";

export function quoteShellArg(value: string, windows = IS_WINDOWS): string {
  if (windows) {
    return `'${value.replace(/'/g, "''")}'`;
  }
  return `'${value.replace(/'/g, "'\\''")}'`;
}
