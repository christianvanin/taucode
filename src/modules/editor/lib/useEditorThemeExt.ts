// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import { usePreferencesStore } from "@/modules/settings/preferences";
import { resolveEditorThemeId, useTheme } from "@/modules/theme";
import type { Extension } from "@codemirror/state";
import { useMemo } from "react";
import { EDITOR_THEME_EXT } from "./themes";

/** Resolves the active CodeMirror theme extension, honoring the "auto" pairing. */
export function useEditorThemeExt(): Extension {
  const pref = usePreferencesStore((s) => s.editorTheme);
  const { resolvedMode } = useTheme();
  return useMemo(() => {
    const id = resolveEditorThemeId(pref, resolvedMode);
    return EDITOR_THEME_EXT[id] ?? EDITOR_THEME_EXT.atomone;
  }, [pref, resolvedMode]);
}
