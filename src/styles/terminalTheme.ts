// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import { readTerminalTokens } from "@/styles/tokens";
import { hasActiveExtensionBackground } from "@/modules/extensions/overlayStore";
import type { ITheme } from "@xterm/xterm";

export function buildTerminalTheme(): ITheme {
  const t = readTerminalTokens();
  const extBg = hasActiveExtensionBackground();
  return {
    background: extBg ? "#00000000" : t.background,
    foreground: t.foreground,
    cursor: t.cursor,
    cursorAccent: t.cursorAccent,
    selectionBackground: t.selection,
    black: t.ansiBlack,
    red: t.ansiRed,
    green: t.ansiGreen,
    yellow: t.ansiYellow,
    blue: t.ansiBlue,
    magenta: t.ansiMagenta,
    cyan: t.ansiCyan,
    white: t.ansiWhite,
    brightBlack: t.ansiBrightBlack,
    brightRed: t.ansiBrightRed,
    brightGreen: t.ansiBrightGreen,
    brightYellow: t.ansiBrightYellow,
    brightBlue: t.ansiBrightBlue,
    brightMagenta: t.ansiBrightMagenta,
    brightCyan: t.ansiBrightCyan,
    brightWhite: t.ansiBrightWhite,
  };
}
