// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import { isMarkdownPath, isSvgPath } from "@/lib/utils";
import {
  findLeafCwd,
  hasLeaf,
  leafIds,
  nextLeafId,
  type PaneBounds,
  type PaneDirection,
  type PaneNode,
  removeLeaf,
  type SplitDir,
  setLeafCwd as setLeafCwdInTree,
  siblingLeafOf,
  splitLeaf,
  swapLeafInDirection,
} from "@/modules/terminal/lib/panes";
import { disposeSession } from "@/modules/terminal/lib/useTerminalSession";
import { useCallback, useEffect, useRef, useState } from "react";

// Matches the renderer slot pool size — over this we'd evict an active leaf.
export const MAX_PANES_PER_TAB = 4;

type TabBase = {
  spaceId: string;
  /** Restored from disk, not yet activated: rendered as a placeholder, not mounted. */
  cold?: boolean;
};

export type TerminalTab = TabBase & {
  id: number;
  kind: "terminal";
  title: string;
  cwd?: string;
  paneTree: PaneNode;
  activeLeafId: number;
  /** Private terminal mode. */
  private?: boolean;
  /** User-set label that overrides the cwd-derived name. Survives cd. */
  customTitle?: string;
};

export type EditorTab = TabBase & {
  id: number;
  kind: "editor";
  title: string;
  path: string;
  dirty: boolean;
  /**
   * True while the tab is in the transient "preview" state — opened by a
   * single-click in the explorer and not yet pinned by the user. A preview tab
   * is replaced by the next single-click rather than accumulating.
   */
  preview: boolean;
  overrideLanguage?: string | null;
  /** True when the tab is an unsaved scratch/temporary file. */
  isTemporary?: boolean;
};

export type PreviewTab = TabBase & {
  id: number;
  kind: "preview";
  title: string;
  url: string;
};

export type MarkdownTab = TabBase & {
  id: number;
  kind: "markdown";
  title: string;
  path: string;
};

export type SvgTab = TabBase & {
  id: number;
  kind: "svg";
  title: string;
  path: string;
};

export type GitDiffTab = TabBase & {
  id: number;
  kind: "git-diff";
  title: string;
  path: string;
  repoRoot: string;
  mode: "-" | "+";
  originalPath: string | null;
};

export type GitHistoryTab = TabBase & {
  id: number;
  kind: "git-history";
  title: string;
  repoRoot: string;
};

export type GitCommitFileDiffTab = TabBase & {
  id: number;
  kind: "git-commit-file";
  title: string;
  repoRoot: string;
  sha: string;
  shortSha: string;
  subject: string;
  path: string;
  originalPath: string | null;
};

export type SettingsTabId =
  | "general"
  | "editor"
  | "lsp"
  | "shortcuts"
  | "runners"
  | "ai"
  | "extensions";

export type SettingsTab = TabBase & {
  id: number;
  kind: "settings";
  title: string;
  activeSettingsTab?: SettingsTabId;
};

export type CommandPaletteTab = TabBase & {
  id: number;
  kind: "command-palette";
  title: string;
  initialMode?: "commands" | "content";
  focusTick?: number;
};

export type AntigravityTab = TabBase & {
  id: number;
  kind: "antigravity";
  title: string;
  targetRoute?: string;
  targetScreen?: string;
};

export type ExtensionTab = TabBase & {
  id: number;
  kind: "extension";
  title: string;
  extensionId: string;
  tabContributionId: string;
  path?: string;
  params?: Record<string, unknown>;
};

export type Tab =
  | TerminalTab
  | EditorTab
  | PreviewTab
  | MarkdownTab
  | SvgTab
  | GitDiffTab
  | GitHistoryTab
  | GitCommitFileDiffTab
  | SettingsTab
  | CommandPaletteTab
  | AntigravityTab
  | ExtensionTab;

export type TabPatch = Partial<{
  title: string;
  cwd: string;
  path: string;
  dirty: boolean;
  url: string;
  /** Empty string resets a terminal tab to its cwd-derived name. */
  customTitle: string;
  overrideLanguage: string | null;
  isTemporary: boolean;
}>;

function basename(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : path;
}

function titleFromUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.host || url;
  } catch {
    return url || "preview";
  }
}

export const DEFAULT_SPACE_ID = "default";

// Returns the tab at position `idx` within the given space, or undefined when
// idx is out of range or no matching space tab exists.
export function pickTabBySpaceIndex(
  tabs: Tab[],
  idx: number,
  spaceId: string,
): Tab | undefined {
  const pool = tabs.filter((t) => t.spaceId === spaceId);
  return pool[idx];
}

// Next active after close, scoped to the closing tab's space. null = last tab of
// its space, which callers treat as "refuse to close".
export function nextActiveInSpace(
  tabs: Tab[],
  closingId: number,
): number | null {
  const closing = tabs.find((t) => t.id === closingId);
  if (!closing) return null;
  const sameSpace = tabs.filter((t) => t.spaceId === closing.spaceId);
  if (sameSpace.length <= 1) return null;
  const idx = sameSpace.findIndex((t) => t.id === closingId);
  return (sameSpace[idx - 1] ?? sameSpace[idx + 1]).id;
}

// Gap index is relative to the space's own strip, including the dragged tab.
export function reorderTabsByGap(
  tabs: Tab[],
  fromId: number,
  toGapIndex: number,
): Tab[] {
  const moved = tabs.find((t) => t.id === fromId);
  if (!moved) return tabs;
  const sameSpace = tabs.filter((t) => t.spaceId === moved.spaceId);
  const spaceFrom = sameSpace.findIndex((t) => t.id === fromId);
  let spaceTarget = toGapIndex > spaceFrom ? toGapIndex - 1 : toGapIndex;
  spaceTarget = Math.max(0, Math.min(spaceTarget, sameSpace.length - 1));
  if (spaceTarget === spaceFrom) return tabs;
  const anchor = sameSpace[spaceTarget];
  const next = tabs.filter((t) => t.id !== fromId);
  const anchorIdx = next.findIndex((t) => t.id === anchor.id);
  const insertIdx = spaceTarget > spaceFrom ? anchorIdx + 1 : anchorIdx;
  next.splice(insertIdx, 0, moved);
  return next;
}

function coldTerminalTab(
  tabId: number,
  leafId: number,
  spaceId: string,
  cwd?: string,
): TerminalTab {
  return {
    id: tabId,
    kind: "terminal",
    spaceId,
    cold: true,
    title: cwd ? basename(cwd) : "shell",
    cwd,
    paneTree: { kind: "leaf", id: leafId, cwd },
    activeLeafId: leafId,
  };
}

// Plans the removal of a deleted space's tabs while keeping the invariant that
// the now-active `fallbackSpaceId` always has at least one tab (a cold one is
// spawned when it would be left empty). Returns null when nothing to remove.
export function planSpaceRemoval(
  tabs: Tab[],
  currentActiveId: number,
  spaceId: string,
  fallbackSpaceId: string,
  fallbackCwd: string | undefined,
  allocId: () => number,
): { tabs: Tab[]; disposeLeafIds: number[]; activeId: number } | null {
  const removed = tabs.filter((t) => t.spaceId === spaceId);
  const nextWithoutSpace = tabs.filter((t) => t.spaceId !== spaceId);
  if (
    removed.length === 0 &&
    nextWithoutSpace.some((t) => t.spaceId === fallbackSpaceId)
  ) {
    return null;
  }
  const disposeLeafIds = removed
    .filter((t) => t.kind === "terminal")
    .flatMap((t) => leafIds((t as TerminalTab).paneTree));
  let next = nextWithoutSpace;
  let activeId = currentActiveId;
  if (!next.some((t) => t.spaceId === fallbackSpaceId)) {
    const tabId = allocId();
    next = [...next, coldTerminalTab(tabId, allocId(), fallbackSpaceId, fallbackCwd)];
    activeId = tabId;
  } else if (!next.some((t) => t.id === currentActiveId)) {
    const inFallback = next.filter((t) => t.spaceId === fallbackSpaceId);
    activeId = inFallback[inFallback.length - 1].id;
  }
  return { tabs: next, disposeLeafIds, activeId };
}

export function useTabs(_initial?: Partial<TerminalTab>) {
  const [tabs, setTabs] = useState<Tab[]>(() => []);
  const [activeId, setActiveId] = useState(0);
  // Gates warming until boot resolves the restore, so no shell spawns before it.
  const [booted, setBooted] = useState(false);
  const nextIdRef = useRef(1);
  const activeSpaceIdRef = useRef(DEFAULT_SPACE_ID);
  const tabsRef = useRef(tabs);
  const activeIdRef = useRef(activeId);

  // Synchronous state committers so rapid sequential open/close calls (e.g. from AI agent
  // eval requests or batch commands) never read a stale tabsRef/activeIdRef before React flushes.
  const commitTabs = useCallback((next: Tab[]) => {
    tabsRef.current = next;
    setTabs(next);
  }, []);

  const commitActiveId = useCallback((next: number | ((prev: number) => number)) => {
    const resolved =
      typeof next === "function" ? next(activeIdRef.current) : next;
    activeIdRef.current = resolved;
    setActiveId(resolved);
  }, []);

  const updateTabsSync = useCallback((updater: (curr: Tab[]) => Tab[]) => {
    const next = updater(tabsRef.current);
    if (next === tabsRef.current) return;
    tabsRef.current = next;
    setTabs(next);
  }, []);

  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  // Activating a cold tab warms it: one choke point for every activation path.
  useEffect(() => {
    if (!booted) return;
    updateTabsSync((curr) => {
      const t = curr.find((x) => x.id === activeId);
      if (!t?.cold) return curr;
      return curr.map((x) => (x.id === activeId ? { ...x, cold: false } : x));
    });
  }, [activeId, booted, updateTabsSync]);

  const allocId = useCallback(() => nextIdRef.current++, []);

  const markBooted = useCallback(() => setBooted(true), []);

  const setActiveSpaceForNewTabs = useCallback((spaceId: string) => {
    activeSpaceIdRef.current = spaceId;
  }, []);

  const replaceTabs = useCallback(
    (next: Tab[], nextActiveId: number) => {
      if (next.length === 0) return;
      commitTabs(next);
      commitActiveId(nextActiveId);
    },
    [commitTabs, commitActiveId],
  );

  // Appends a cold terminal tab to a space without stealing focus, so the
  // overview can populate a space in place; it spawns when first opened.
  const newTabInSpace = useCallback(
    (spaceId: string, cwd?: string) => {
      const tabId = nextIdRef.current++;
      const leafId = nextIdRef.current++;
      updateTabsSync((curr) => [
        ...curr,
        {
          id: tabId,
          kind: "terminal",
          spaceId,
          cold: true,
          title: cwd ? basename(cwd) : "shell",
          cwd,
          paneTree: { kind: "leaf", id: leafId, cwd },
          activeLeafId: leafId,
        },
      ]);
      return tabId;
    },
    [updateTabsSync],
  );

  // Reassigns a tab to another space. Returns true when the moved tab was active
  // and emptied its source space, so the caller should follow it into the target.
  const moveTabToSpace = useCallback(
    (tabId: number, targetSpaceId: string): boolean => {
      const curr = tabsRef.current;
      const tab = curr.find((t) => t.id === tabId);
      if (!tab || tab.spaceId === targetSpaceId) return false;
      const next = curr.map((t) =>
        t.id === tabId ? ({ ...t, spaceId: targetSpaceId } as Tab) : t,
      );
      commitTabs(next);
      if (activeIdRef.current !== tabId) return false;
      const fallback = nextActiveInSpace(curr, tabId);
      if (fallback !== null) {
        commitActiveId(fallback);
        return false;
      }
      return true;
    },
    [commitTabs, commitActiveId],
  );

  // Positions a tab next to a target tab, inheriting the target's space. Returns
  // true when the active tab crossed into the target space and emptied its
  // source, so the caller should follow it.
  const reorderTab = useCallback(
    (tabId: number, targetTabId: number, edge: "top" | "bottom"): boolean => {
      if (tabId === targetTabId) return false;
      const curr = tabsRef.current;
      const moved = curr.find((t) => t.id === tabId);
      const target = curr.find((t) => t.id === targetTabId);
      if (!moved || !target) return false;
      const crossSpace = moved.spaceId !== target.spaceId;
      updateTabsSync((prev) => {
        const without = prev.filter((t) => t.id !== tabId);
        let idx = without.findIndex((t) => t.id === targetTabId);
        if (idx < 0) return prev;
        if (edge === "bottom") idx += 1;
        const next: Tab = crossSpace
          ? ({ ...moved, spaceId: target.spaceId } as Tab)
          : moved;
        without.splice(idx, 0, next);
        return without;
      });
      if (!crossSpace || activeIdRef.current !== tabId) return false;
      const fallback = nextActiveInSpace(curr, tabId);
      if (fallback !== null) {
        commitActiveId(fallback);
        return false;
      }
      return true;
    },
    [updateTabsSync, commitActiveId],
  );

  const removeTabsForSpace = useCallback(
    (spaceId: string, fallbackSpaceId: string, fallbackCwd?: string) => {
      const curr = tabsRef.current;
      const plan = planSpaceRemoval(
        curr,
        activeIdRef.current,
        spaceId,
        fallbackSpaceId,
        fallbackCwd,
        () => nextIdRef.current++,
      );
      if (!plan) return;
      commitTabs(plan.tabs);
      commitActiveId(plan.activeId);
      for (const lid of plan.disposeLeafIds) disposeSession(lid);
    },
    [commitTabs, commitActiveId],
  );

  const newTab = useCallback(
    (cwd?: string) => {
      const tabId = nextIdRef.current++;
      const leafId = nextIdRef.current++;
      commitTabs([
        ...tabsRef.current,
        {
          id: tabId,
          kind: "terminal",
          spaceId: activeSpaceIdRef.current,
          title: "shell",
          cwd,
          paneTree: { kind: "leaf", id: leafId, cwd },
          activeLeafId: leafId,
        },
      ]);
      commitActiveId(tabId);
      return tabId;
    },
    [commitTabs, commitActiveId],
  );

  const newPrivateTab = useCallback(
    (cwd?: string) => {
      const tabId = nextIdRef.current++;
      const leafId = nextIdRef.current++;
      commitTabs([
        ...tabsRef.current,
        {
          id: tabId,
          kind: "terminal",
          spaceId: activeSpaceIdRef.current,
          title: "private",
          cwd,
          paneTree: { kind: "leaf", id: leafId, cwd },
          activeLeafId: leafId,
          private: true,
        },
      ]);
      commitActiveId(tabId);
      return tabId;
    },
    [commitTabs, commitActiveId],
  );

  /**
   * Opens a file in an editor tab.
   *
   * - `pin = true` (default) — opens or activates a **persistent** tab.
   *   If the path is currently in the preview slot it is promoted in-place.
   *   Use this for programmatic opens (AI diff, New File dialog, etc.).
   * - `pin = false` — VSCode-style **preview** tab. A single shared slot is
   *   reused: if a persistent tab for the path already exists it is activated;
   *   otherwise the current preview slot is replaced with the new path.
   */
  const openFileTab = useCallback(
    (path: string, pin = true, isTemporary = false) => {
      const curr = tabsRef.current;
      const spaceId = activeSpaceIdRef.current;
      if (pin) {
        // Persistent open: find any existing editor tab in the active space, pin it if needed.
        const existing = curr.find(
          (t) => t.kind === "editor" && t.spaceId === spaceId && t.path === path,
        );
        if (existing) {
          if ((existing as EditorTab).preview) {
            commitTabs(
              curr.map((t) =>
                t.id === existing.id ? { ...t, preview: false } : t,
              ),
            );
          }
          commitActiveId(existing.id);
          return existing.id;
        }
        const id = nextIdRef.current++;
        commitTabs([
          ...curr,
          {
            id,
            kind: "editor" as const,
            spaceId,
            title: basename(path),
            path,
            dirty: false,
            preview: false,
            isTemporary,
          },
        ]);
        commitActiveId(id);
        return id;
      } else {
        // Preview open: persistent tab for this path in the active space takes priority.
        const persistent = curr.find(
          (t) =>
            t.kind === "editor" &&
            t.spaceId === spaceId &&
            t.path === path &&
            !(t as EditorTab).preview,
        );
        if (persistent) {
          commitActiveId(persistent.id);
          return persistent.id;
        }
        // Reuse the slot if it already shows the same path in the active space.
        const existingPreview = curr.find(
          (t) =>
            t.kind === "editor" &&
            t.spaceId === spaceId &&
            t.path === path &&
            (t as EditorTab).preview,
        );
        if (existingPreview) {
          commitActiveId(existingPreview.id);
          return existingPreview.id;
        }
        // Replace the current preview slot in the active space, or append a new one.
        const previewIdx = curr.findIndex(
          (t) =>
            t.kind === "editor" &&
            t.spaceId === spaceId &&
            (t as EditorTab).preview,
        );
        const id = nextIdRef.current++;
        const tab: EditorTab = {
          id,
          kind: "editor",
          spaceId,
          title: basename(path),
          path,
          dirty: false,
          preview: true,
        };
        let nextTabs: Tab[];
        if (previewIdx === -1) {
          nextTabs = [...curr, tab];
        } else {
          nextTabs = [...curr];
          nextTabs[previewIdx] = tab;
        }
        commitTabs(nextTabs);
        commitActiveId(id);
        return id;
      }
    },
    [commitTabs, commitActiveId],
  );

  /**
   * Promotes a preview tab to a persistent one. Called on double-click of the
   * tab title in the tab bar. Dirty edits also auto-promote (see `updateTab`).
   */
  const pinTab = useCallback(
    (id: number) => {
      updateTabsSync((curr) =>
        curr.map((t) =>
          t.id === id && t.kind === "editor" ? { ...t, preview: false } : t,
        ),
      );
    },
    [updateTabsSync],
  );

  const openSettingsTab = useCallback(
    (settingsTabId?: SettingsTabId) => {
      const curr = tabsRef.current;
      const spaceId = activeSpaceIdRef.current;
      const existing = curr.find((t) => t.kind === "settings");
      if (existing) {
        const needsSpaceMove = existing.spaceId !== spaceId;
        const needsSectionUpdate =
          Boolean(settingsTabId) &&
          (existing as SettingsTab).activeSettingsTab !== settingsTabId;
        if (needsSpaceMove || needsSectionUpdate) {
          commitTabs(
            curr.map((t) =>
              t.id === existing.id
                ? {
                    ...t,
                    spaceId,
                    ...(settingsTabId ? { activeSettingsTab: settingsTabId } : {}),
                  }
                : t,
            ),
          );
        }
        commitActiveId(existing.id);
        return existing.id;
      }
      const id = nextIdRef.current++;
      commitTabs([
        ...curr,
        {
          id,
          kind: "settings" as const,
          spaceId,
          title: "Settings",
          activeSettingsTab: settingsTabId,
        },
      ]);
      commitActiveId(id);
      return id;
    },
    [commitTabs, commitActiveId],
  );

  const openCommandPaletteTab = useCallback(
    (mode: "commands" | "content" = "commands", title = "Command Palette") => {
      const curr = tabsRef.current;
      const spaceId = activeSpaceIdRef.current;
      const existing = curr.find(
        (t) => t.kind === "command-palette" && t.spaceId === spaceId,
      );
      if (existing) {
        commitTabs(
          curr.map((t) =>
            t.id === existing.id && t.kind === "command-palette"
              ? {
                  ...t,
                  title,
                  initialMode: mode,
                  focusTick: (t.focusTick ?? 0) + 1,
                }
              : t,
          ),
        );
        commitActiveId(existing.id);
        return existing.id;
      }
      const id = nextIdRef.current++;
      commitTabs([
        ...curr,
        {
          id,
          kind: "command-palette",
          spaceId,
          title,
          initialMode: mode,
          focusTick: 1,
        },
      ]);
      commitActiveId(id);
      return id;
    },
    [commitTabs, commitActiveId],
  );

  const openAntigravityTab = useCallback(() => {
    const curr = tabsRef.current;
    const spaceId = activeSpaceIdRef.current;
    const existing = curr.find(
      (t) =>
        t.kind === "antigravity" && t.spaceId === spaceId && !t.targetRoute,
    );
    if (existing) {
      commitActiveId(existing.id);
      return existing.id;
    }
    const id = nextIdRef.current++;
    commitTabs([
      ...curr,
      {
        id,
        kind: "antigravity" as const,
        spaceId,
        title: "Antigravity",
      },
    ]);
    commitActiveId(id);
    return id;
  }, [commitTabs, commitActiveId]);

  const openAntigravitySettingsTab = useCallback(
    (targetScreen?: string) => {
      const screen = targetScreen || "General";
      const curr = tabsRef.current;
      const spaceId = activeSpaceIdRef.current;
      const existing = curr.find(
        (t) =>
          t.kind === "antigravity" && t.targetRoute === "settings-standalone",
      );
      if (existing) {
        if (
          existing.spaceId !== spaceId ||
          (existing as AntigravityTab).targetScreen !== screen
        ) {
          commitTabs(
            curr.map((t) =>
              t.id === existing.id
                ? { ...t, spaceId, targetScreen: screen }
                : t,
            ),
          );
        }
        commitActiveId(existing.id);
        return existing.id;
      }
      const id = nextIdRef.current++;
      commitTabs([
        ...curr,
        {
          id,
          kind: "antigravity" as const,
          spaceId,
          title: "Antigravity Settings",
          targetRoute: "settings-standalone",
          targetScreen: screen,
        },
      ]);
      commitActiveId(id);
      return id;
    },
    [commitTabs, commitActiveId],
  );

  const newPreviewTab = useCallback(
    (url: string, customTitle?: string) => {
      const id = nextIdRef.current++;
      commitTabs([
        ...tabsRef.current,
        {
          id,
          kind: "preview",
          spaceId: activeSpaceIdRef.current,
          title: customTitle || titleFromUrl(url),
          url,
        },
      ]);
      commitActiveId(id);
      return id;
    },
    [commitTabs, commitActiveId],
  );

  const newMarkdownTab = useCallback(
    (path: string, customTitle?: string) => {
      const curr = tabsRef.current;
      const spaceId = activeSpaceIdRef.current;
      const existing = curr.find(
        (t) =>
          t.kind === "markdown" && t.spaceId === spaceId && t.path === path,
      );
      if (existing) {
        if (customTitle && existing.title !== customTitle) {
          commitTabs(
            curr.map((x) =>
              x.id === existing.id ? { ...x, title: customTitle } : x,
            ),
          );
        }
        commitActiveId(existing.id);
        return existing.id;
      }
      const id = nextIdRef.current++;
      commitTabs([
        ...curr,
        {
          id,
          kind: "markdown",
          spaceId,
          title: customTitle || basename(path),
          path,
        },
      ]);
      commitActiveId(id);
      return id;
    },
    [commitTabs, commitActiveId],
  );

  const setOverrideLanguage = useCallback(
    (id: number, lang: string | null) => {
      updateTabsSync((curr) =>
        curr.map((t) => {
          if (t.id !== id || t.kind !== "editor") return t;
          return {
            ...t,
            overrideLanguage: lang,
          };
        }),
      );
    },
    [updateTabsSync],
  );

  const setMarkdownView = useCallback(
    (id: number, mode: "rendered" | "raw") => {
      updateTabsSync((curr) =>
        curr.map((t) => {
          if (
            t.id !== id ||
            !isMarkdownPath((t as { path?: string }).path ?? "")
          )
            return t;
          if (mode === "raw" && t.kind === "markdown") {
            return {
              ...t,
              kind: "editor" as const,
              dirty: false,
              preview: false,
              overrideLanguage:
                (t as { overrideLanguage?: string | null }).overrideLanguage ??
                null,
            };
          }
          if (mode === "rendered" && t.kind === "editor") {
            if (t.dirty) return t;
            return {
              id: t.id,
              kind: "markdown" as const,
              spaceId: t.spaceId,
              cold: t.cold,
              title: t.title,
              path: t.path,
              overrideLanguage: t.overrideLanguage ?? null,
            };
          }
          return t;
        }),
      );
    },
    [updateTabsSync],
  );

  const newSvgTab = useCallback(
    (path: string) => {
      const curr = tabsRef.current;
      const spaceId = activeSpaceIdRef.current;
      const existing = curr.find(
        (t) => t.kind === "svg" && t.spaceId === spaceId && t.path === path,
      );
      if (existing) {
        commitActiveId(existing.id);
        return existing.id;
      }
      const id = nextIdRef.current++;
      commitTabs([
        ...curr,
        {
          id,
          kind: "svg",
          spaceId,
          title: basename(path),
          path,
        },
      ]);
      commitActiveId(id);
      return id;
    },
    [commitTabs, commitActiveId],
  );

  const openExtensionTab = useCallback(
    (input: {
      extensionId: string;
      tabContributionId: string;
      title?: string;
      path?: string;
      params?: Record<string, unknown>;
    }) => {
      const curr = tabsRef.current;
      const spaceId = activeSpaceIdRef.current;
      const existing = curr.find(
        (t) =>
          t.kind === "extension" &&
          t.spaceId === spaceId &&
          (t as ExtensionTab).extensionId === input.extensionId &&
          (t as ExtensionTab).tabContributionId === input.tabContributionId &&
          (input.path
            ? (t as ExtensionTab).path === input.path
            : !(t as ExtensionTab).path),
      );
      if (existing) {
        commitActiveId(existing.id);
        return existing.id;
      }

      const id = nextIdRef.current++;
      commitTabs([
        ...curr,
        {
          id,
          kind: "extension",
          spaceId,
          title: input.title || input.tabContributionId,
          extensionId: input.extensionId,
          tabContributionId: input.tabContributionId,
          path: input.path,
          params: input.params,
        } satisfies ExtensionTab,
      ]);
      commitActiveId(id);
      return id;
    },
    [commitTabs, commitActiveId],
  );

  const setSvgView = useCallback(
    (id: number, mode: "preview" | "raw") => {
      updateTabsSync((curr) =>
        curr.map((t) => {
          if (t.id !== id || !isSvgPath((t as { path?: string }).path ?? ""))
            return t;
          if (mode === "raw" && t.kind === "svg") {
            return {
              ...t,
              kind: "editor" as const,
              dirty: false,
              preview: false,
              overrideLanguage:
                (t as { overrideLanguage?: string | null }).overrideLanguage ??
                null,
            };
          }
          if (mode === "preview" && t.kind === "editor") {
            if (t.dirty) return t;
            return {
              id: t.id,
              kind: "svg" as const,
              spaceId: t.spaceId,
              cold: t.cold,
              title: t.title,
              path: t.path,
              overrideLanguage: t.overrideLanguage ?? null,
            };
          }
          return t;
        }),
      );
    },
    [updateTabsSync],
  );

  const openGitDiffTab = useCallback(
    (input: {
      path: string;
      repoRoot: string;
      mode: "-" | "+";
      originalPath?: string | null;
      title?: string;
    }) => {
      const curr = tabsRef.current;
      const spaceId = activeSpaceIdRef.current;
      const existing = curr.find(
        (t) =>
          t.kind === "git-diff" &&
          t.spaceId === spaceId &&
          t.repoRoot === input.repoRoot &&
          t.path === input.path &&
          t.mode === input.mode,
      );
      const computedTitle =
        input.title ?? `${basename(input.path)} (${input.mode})`;
      const originalPath = input.originalPath ?? null;

      if (existing) {
        commitTabs(
          curr.map((t) =>
            t.id === existing.id
              ? { ...t, title: computedTitle, originalPath }
              : t,
          ),
        );
        commitActiveId(existing.id);
        return existing.id;
      }

      const id = nextIdRef.current++;
      commitTabs([
        ...curr,
        {
          id,
          kind: "git-diff",
          spaceId,
          title: computedTitle,
          path: input.path,
          repoRoot: input.repoRoot,
          mode: input.mode,
          originalPath,
        } satisfies GitDiffTab,
      ]);
      commitActiveId(id);
      return id;
    },
    [commitTabs, commitActiveId],
  );

  const openCommitHistoryTab = useCallback(
    (input: { repoRoot: string; branch?: string | null }) => {
      const curr = tabsRef.current;
      const spaceId = activeSpaceIdRef.current;
      const existing = curr.find(
        (t) =>
          t.kind === "git-history" &&
          t.spaceId === spaceId &&
          t.repoRoot === input.repoRoot,
      );
      const title = input.branch ? `History · ${input.branch}` : "Git History";
      if (existing) {
        commitTabs(
          curr.map((t) => (t.id === existing.id ? { ...t, title } : t)),
        );
        commitActiveId(existing.id);
        return existing.id;
      }
      const id = nextIdRef.current++;
      commitTabs([
        ...curr,
        {
          id,
          kind: "git-history",
          spaceId,
          title,
          repoRoot: input.repoRoot,
        } satisfies GitHistoryTab,
      ]);
      commitActiveId(id);
      return id;
    },
    [commitTabs, commitActiveId],
  );

  const openCommitFileDiffTab = useCallback(
    (input: {
      repoRoot: string;
      sha: string;
      shortSha: string;
      subject: string;
      path: string;
      originalPath: string | null;
    }) => {
      const curr = tabsRef.current;
      const spaceId = activeSpaceIdRef.current;
      const existing = curr.find(
        (t) =>
          t.kind === "git-commit-file" &&
          t.spaceId === spaceId &&
          t.repoRoot === input.repoRoot &&
          t.sha === input.sha &&
          t.path === input.path,
      );
      const title = `${basename(input.path)} @ ${input.shortSha}`;
      if (existing) {
        commitTabs(
          curr.map((t) =>
            t.id === existing.id
              ? {
                  ...t,
                  title,
                  subject: input.subject,
                  originalPath: input.originalPath,
                }
              : t,
          ),
        );
        commitActiveId(existing.id);
        return existing.id;
      }
      const id = nextIdRef.current++;
      commitTabs([
        ...curr,
        {
          id,
          kind: "git-commit-file",
          spaceId,
          title,
          repoRoot: input.repoRoot,
          sha: input.sha,
          shortSha: input.shortSha,
          subject: input.subject,
          path: input.path,
          originalPath: input.originalPath,
        } satisfies GitCommitFileDiffTab,
      ]);
      commitActiveId(id);
      return id;
    },
    [commitTabs, commitActiveId],
  );

  const closeTab = useCallback(
    (id: number) => {
      const curr = tabsRef.current;
      const target = curr.find((t) => t.id === id);
      if (!target) return;
      const fallback = nextActiveInSpace(curr, id) ?? 0;
      const toDispose =
        target.kind === "terminal" ? leafIds(target.paneTree) : [];
      const next = curr.filter((t) => t.id !== id);
      commitTabs(next);
      if (activeIdRef.current === id) {
        commitActiveId(fallback);
      }
      for (const lid of toDispose) disposeSession(lid);
    },
    [commitTabs, commitActiveId],
  );

  const updateTab = useCallback(
    (id: number, patch: TabPatch) => {
      updateTabsSync((t) =>
        t.map((x) => {
          if (x.id !== id) return x;
          if (x.kind === "terminal") {
            return {
              ...x,
              ...(patch.title !== undefined && { title: patch.title }),
              ...(patch.cwd !== undefined && { cwd: patch.cwd }),
              ...(patch.customTitle !== undefined && {
                customTitle:
                  patch.customTitle === "" ? undefined : patch.customTitle,
              }),
            };
          }
          if (x.kind === "preview") {
            return {
              ...x,
              ...(patch.title !== undefined && { title: patch.title }),
              ...(patch.url !== undefined && {
                url: patch.url,
                title: patch.title ?? titleFromUrl(patch.url),
              }),
            };
          }
          if (x.kind === "markdown") {
            return {
              ...x,
              ...(patch.title !== undefined && { title: patch.title }),
            };
          }
          if (x.kind === "svg") {
            return {
              ...x,
              ...(patch.title !== undefined && { title: patch.title }),
              ...(patch.path !== undefined && { path: patch.path }),
            };
          }
          // editor tab: auto-promote from preview the moment the file becomes dirty.
          const autoPin =
            patch.dirty === true && (x as EditorTab).preview
              ? { preview: false }
              : {};
          return {
            ...x,
            ...autoPin,
            ...(patch.title !== undefined && { title: patch.title }),
            ...(patch.dirty !== undefined && { dirty: patch.dirty }),
            ...(patch.path !== undefined && { path: patch.path }),
            ...(patch.overrideLanguage !== undefined && {
              overrideLanguage: patch.overrideLanguage,
            }),
            ...(patch.isTemporary !== undefined && {
              isTemporary: patch.isTemporary,
            }),
          };
        }),
      );
    },
    [updateTabsSync],
  );

  const selectByIndex = useCallback(
    (idx: number, spaceId?: string) => {
      const curr = tabsRef.current;
      const t = spaceId ? pickTabBySpaceIndex(curr, idx, spaceId) : curr[idx];
      if (t) commitActiveId(t.id);
    },
    [commitActiveId],
  );

  /** Update a leaf's cwd; mirror to the tab's `cwd` when the leaf is active.
   * Bails out without setTabs when nothing actually changed — shell integration
   * re-emits OSC 7 on every prompt, including empty Enters, so this fires at
   * keystroke rate. Always-setTabs there cascades a paneTree re-render across
   * every open tab. */
  const setLeafCwd = useCallback(
    (leafId: number, cwd: string) => {
      updateTabsSync((curr) => {
        let changed = false;
        const next = curr.map((t) => {
          if (t.kind !== "terminal" || !hasLeaf(t.paneTree, leafId)) return t;
          const paneTree = setLeafCwdInTree(t.paneTree, leafId, cwd);
          const isActive = t.activeLeafId === leafId;
          const cwdChanged = isActive && t.cwd !== cwd;
          if (paneTree === t.paneTree && !cwdChanged) return t;
          changed = true;
          return { ...t, paneTree, ...(cwdChanged && { cwd }) };
        });
        return changed ? next : curr;
      });
    },
    [updateTabsSync],
  );

  const focusPane = useCallback(
    (tabId: number, leafId: number) => {
      updateTabsSync((curr) =>
        curr.map((t) => {
          if (t.id !== tabId || t.kind !== "terminal") return t;
          if (!hasLeaf(t.paneTree, leafId)) return t;
          if (t.activeLeafId === leafId) return t;
          const cwd = findLeafCwd(t.paneTree, leafId);
          return {
            ...t,
            activeLeafId: leafId,
            ...(cwd !== undefined && { cwd }),
          };
        }),
      );
    },
    [updateTabsSync],
  );

  const focusNextPaneInTab = useCallback(
    (tabId: number, delta: 1 | -1) => {
      updateTabsSync((curr) =>
        curr.map((t) => {
          if (t.id !== tabId || t.kind !== "terminal") return t;
          const next = nextLeafId(t.paneTree, t.activeLeafId, delta);
          if (next === t.activeLeafId) return t;
          const cwd = findLeafCwd(t.paneTree, next);
          return {
            ...t,
            activeLeafId: next,
            ...(cwd !== undefined && { cwd }),
          };
        }),
      );
    },
    [updateTabsSync],
  );

  const swapActivePaneInDirection = useCallback(
    (tabId: number, direction: PaneDirection, bounds?: PaneBounds[]) => {
      updateTabsSync((curr) =>
        curr.map((t) => {
          if (t.id !== tabId || t.kind !== "terminal") return t;
          const paneTree = swapLeafInDirection(
            t.paneTree,
            t.activeLeafId,
            direction,
            bounds,
          );
          return paneTree === t.paneTree ? t : { ...t, paneTree };
        }),
      );
    },
    [updateTabsSync],
  );

  /** Split the active leaf of `tabId` along `dir`. Returns the new leaf id. */
  const splitActivePane = useCallback(
    (tabId: number, dir: SplitDir): number | null => {
      let newLeafId: number | null = null;
      updateTabsSync((curr) =>
        curr.map((t) => {
          if (t.id !== tabId || t.kind !== "terminal") return t;
          if (leafIds(t.paneTree).length >= MAX_PANES_PER_TAB) return t;
          const splitId = nextIdRef.current++;
          const leafId = nextIdRef.current++;
          newLeafId = leafId;
          const paneTree = splitLeaf(
            t.paneTree,
            t.activeLeafId,
            splitId,
            leafId,
            dir,
            t.cwd,
          );
          return { ...t, paneTree, activeLeafId: leafId };
        }),
      );
      return newLeafId;
    },
    [updateTabsSync],
  );

  const closePaneByLeaf = useCallback(
    (leafId: number): void => {
      const curr = tabsRef.current;
      const tab = curr.find(
        (t) => t.kind === "terminal" && hasLeaf(t.paneTree, leafId),
      );
      if (tab?.kind !== "terminal") return;
      const newTree = removeLeaf(tab.paneTree, leafId);
      if (newTree === null) {
        const fallback = nextActiveInSpace(curr, tab.id);
        if (fallback === null) return;
        commitTabs(curr.filter((x) => x.id !== tab.id));
        if (activeIdRef.current === tab.id) {
          commitActiveId(fallback);
        }
        disposeSession(leafId);
        return;
      }
      const remaining = leafIds(newTree);
      let newActive = tab.activeLeafId;
      if (tab.activeLeafId === leafId) {
        const sib = siblingLeafOf(tab.paneTree, leafId);
        newActive = sib && remaining.includes(sib) ? sib : remaining[0];
      }
      commitTabs(
        curr.map((x) =>
          x.id === tab.id
            ? { ...x, paneTree: newTree, activeLeafId: newActive }
            : x,
        ),
      );
      disposeSession(leafId);
    },
    [commitTabs, commitActiveId],
  );

  const closeActivePane = useCallback(
    (tabId: number): boolean => {
      const curr = tabsRef.current;
      const t = curr.find((x) => x.id === tabId);
      if (t?.kind !== "terminal") return false;
      const target = t.activeLeafId;
      const newTree = removeLeaf(t.paneTree, target);
      if (newTree === null) {
        const fallback = nextActiveInSpace(curr, tabId);
        if (fallback === null) return false;
        commitTabs(curr.filter((x) => x.id !== tabId));
        if (activeIdRef.current === tabId) {
          commitActiveId(fallback);
        }
        disposeSession(target);
        return true;
      }
      const remaining = leafIds(newTree);
      const sib = siblingLeafOf(t.paneTree, target);
      const newActive = sib && remaining.includes(sib) ? sib : remaining[0];
      commitTabs(
        curr.map((x) =>
          x.id === tabId
            ? { ...x, paneTree: newTree, activeLeafId: newActive }
            : x,
        ),
      );
      disposeSession(target);
      return true;
    },
    [commitTabs, commitActiveId],
  );

  const resetWorkspace = useCallback(
    (cwd?: string) => {
      const tabId = nextIdRef.current++;
      const leafId = nextIdRef.current++;
      const curr = tabsRef.current;
      const toDispose = curr.flatMap((t) =>
        t.kind === "terminal" ? leafIds(t.paneTree) : [],
      );
      commitTabs([
        {
          id: tabId,
          kind: "terminal",
          spaceId: activeSpaceIdRef.current,
          title: "shell",
          cwd,
          paneTree: { kind: "leaf", id: leafId, cwd },
          activeLeafId: leafId,
        },
      ]);
      commitActiveId(tabId);
      for (const lid of toDispose) disposeSession(lid);
    },
    [commitTabs, commitActiveId],
  );

  const reorderTabByGap = useCallback(
    (fromId: number, toGapIndex: number) => {
      updateTabsSync((prev) => reorderTabsByGap(prev, fromId, toGapIndex));
    },
    [updateTabsSync],
  );

  return {
    tabs,
    tabsRef,
    activeId,
    activeIdRef,
    setActiveId: commitActiveId,
    allocId,
    replaceTabs,
    moveTabToSpace,
    reorderTab,
    reorderTabByGap,
    newTabInSpace,
    removeTabsForSpace,
    markBooted,
    setActiveSpaceForNewTabs,
    setOverrideLanguage,
    newTab,
    newPrivateTab,
    openFileTab,
    pinTab,
    openSettingsTab,
    openCommandPaletteTab,
    openAntigravityTab,
    openAntigravitySettingsTab,
    newPreviewTab,
    newMarkdownTab,
    setMarkdownView,
    newSvgTab,
openExtensionTab,
    setSvgView,
    openGitDiffTab,
    openCommitHistoryTab,
    openCommitFileDiffTab,
    closeTab,
    updateTab,
    selectByIndex,
    setLeafCwd,
    focusPane,
    focusNextPaneInTab,
    swapActivePaneInDirection,
    splitActivePane,
    closeActivePane,
    closePaneByLeaf,
    resetWorkspace,
  };
}
