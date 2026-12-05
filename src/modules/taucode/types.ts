// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

export interface TauCodeConfig {
  name?: string;
  file?: string;
  script?: string;
  windowsFile?: string;
  windowsScript?: string;
  command?: string;
  args?: string[];
  cwd?: string;
}

export type TauCodeActionType = "compile" | "run";
