// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import type { GitStatusCode } from "./gitStatusUtils";

// Soft filename tint, new-VS-Code direction: color the name, no badges.
export function explorerGitTextClass(code: GitStatusCode): string {
  switch (code) {
    case "M":
      return "text-yellow-600 dark:text-amber-200/85";
    case "A":
    case "U":
      return "text-emerald-700 dark:text-[#73C991]/90";
    case "R":
      return "text-sky-700 dark:text-sky-300/85";
    case "D":
      return "text-rose-600 dark:text-rose-200/80";
  }
}
