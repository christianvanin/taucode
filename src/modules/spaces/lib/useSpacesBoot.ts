// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import { invoke } from "@tauri-apps/api/core";
import { getExplicitLaunchDir } from "@/lib/launchDir";
import { native } from "@/lib/native";
import { usePreferencesStore } from "@/modules/settings/preferences";
import type { Tab } from "@/modules/tabs";
import { DEFAULT_SPACE_ID } from "@/modules/tabs/lib/useTabs";
import { isLeaf, type PaneNode } from "@/modules/terminal/lib/panes";
import { parseWorkspaceScopeKey, type WorkspaceEnv } from "@/modules/workspace";
import { useEffect, useRef } from "react";
import { activeSpaceEnv, freshTabCwd } from "./activeSpace";
import { freshTerminalTab, hydrateTabs } from "./serialize";
import {
  deleteSpaceData,
  loadAll,
  newSpaceId,
  type SpaceMeta,
  saveActiveId,
  saveSpacesList,
} from "./store";
import { useSpaces } from "./useSpaces";

type Params = {
  ready: boolean;
  launchCwd: string | null;
  home: string | null;
  allocId: () => number;
  replaceTabs: (tabs: Tab[], activeId: number) => void;
  markBooted: () => void;
  setActiveSpaceForNewTabs: (id: string) => void;
  adoptWorkspaceEnv: (env: WorkspaceEnv) => Promise<string | null>;
};

export async function isReachableDirectory(
  path: string,
  env?: WorkspaceEnv,
): Promise<boolean> {
  try {
    await invoke("fs_read_dir", {
      path,
      showHidden: false,
      gitDecorations: false,
      workspace: env,
    });
    return true;
  } catch {
    return false;
  }
}

export type SanitizeResult = {
  spaces: SpaceMeta[];
  modified: boolean;
  mergedSpaceMap: Map<string, string>;
};

export async function sanitizeAndVerifySpaces(
  spaces: SpaceMeta[],
  home: string | null,
  launchCwd: string | null,
  checkDir: (
    path: string,
    env?: WorkspaceEnv,
  ) => Promise<boolean> = isReachableDirectory,
): Promise<SanitizeResult> {
  let modified = false;
  const verifiedSpaces: SpaceMeta[] = [];

  for (const space of spaces) {
    if (!space.root) {
      verifiedSpaces.push(space);
      continue;
    }

    const r = space.root.replace(/\\/g, "/").toLowerCase();
    const h = home ? home.replace(/\\/g, "/").toLowerCase() : "";
    const l = launchCwd ? launchCwd.replace(/\\/g, "/").toLowerCase() : "";

    // Sanitize legacy spaces whose root was automatically assigned to user home or desktop
    if (
      r === h ||
      r === l ||
      r.endsWith("/desktop") ||
      r.endsWith("/desktop/")
    ) {
      modified = true;
      verifiedSpaces.push({ ...space, root: null });
      continue;
    }

    // In local Windows, a Linux-only root path (like "/" or "/root") is invalid
    if (space.env?.kind === "local" || !space.env) {
      const isWinDrive = /^[a-zA-Z]:[\\/]/.test(space.root.replace(/^\//, ""));
      const isUnc = space.root.startsWith("//") || space.root.startsWith("\\\\");
      if (!isWinDrive && !isUnc) {
        modified = true;
        const newName = space.name.startsWith("WSL") ? "Default" : space.name;
        verifiedSpaces.push({ ...space, root: null, name: newName });
        continue;
      }
    }

    // Verify folder is reachable and accessible
    const reachable = await checkDir(space.root, space.env);
    if (!reachable) {
      modified = true;
      verifiedSpaces.push({ ...space, root: null });
      continue;
    }

    const folderName = space.root.replace(/\\/g, "/").split("/").filter(Boolean).pop();
    if (space.name === "Folder" && folderName) {
      modified = true;
      verifiedSpaces.push({ ...space, name: folderName });
      continue;
    }

    verifiedSpaces.push(space);
  }

  // Deduplicate spaces pointing to the same project root
  const seenRoots = new Map<string, string>(); // normKey -> primarySpaceId
  const deduplicatedSpaces: SpaceMeta[] = [];
  const mergedSpaceMap = new Map<string, string>(); // duplicateId -> primaryId

  for (const space of verifiedSpaces) {
    if (!space.root) {
      deduplicatedSpaces.push(space);
      continue;
    }
    const envKind = space.env?.kind ?? "local";
    const isWsl = envKind === "wsl";
    const normPath = space.root.replace(/\\/g, "/").replace(/\/+$/, "");
    const key = isWsl ? `${envKind}:${normPath}` : `${envKind}:${normPath.toLowerCase()}`;

    if (seenRoots.has(key)) {
      modified = true;
      const primaryId = seenRoots.get(key)!;
      mergedSpaceMap.set(space.id, primaryId);
      continue;
    }

    seenRoots.set(key, space.id);
    deduplicatedSpaces.push(space);
  }

  return { spaces: deduplicatedSpaces, modified, mergedSpaceMap };
}

function uniqueCwds(tabs: Tab[]): string[] {
  const set = new Set<string>();
  const walk = (n: PaneNode) => {
    if (isLeaf(n)) {
      if (n.cwd) set.add(n.cwd);
      return;
    }
    for (const c of n.children) walk(c);
  };
  for (const t of tabs) if (t.kind === "terminal") walk(t.paneTree);
  return [...set];
}

export function useSpacesBoot({
  ready,
  launchCwd,
  home,
  allocId,
  replaceTabs,
  markBooted,
  setActiveSpaceForNewTabs,
  adoptWorkspaceEnv,
}: Params) {
  const done = useRef(false);

  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;

    void (async () => {
      try {
        const explicitDir = getExplicitLaunchDir();
        const folderNameFromPath = (p: string) =>
          p.replace(/\\/g, "/").split("/").filter(Boolean).pop() || "Folder";

        const { spaces, activeId, states } = await loadAll();

        if (spaces.length === 0) {
          // Hydrate prefs before reading the saved workspace env.
          await usePreferencesStore
            .getState()
            .init()
            .catch(() => {});
          const meta: SpaceMeta = {
            id: DEFAULT_SPACE_ID,
            name: explicitDir ? folderNameFromPath(explicitDir) : "Default",
            root: explicitDir ?? null,
            env: explicitDir
              ? { kind: "local" }
              : parseWorkspaceScopeKey(
                  usePreferencesStore.getState().defaultWorkspaceEnv,
                ),
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
          await saveSpacesList([meta]);
          await saveActiveId(DEFAULT_SPACE_ID);
          setActiveSpaceForNewTabs(DEFAULT_SPACE_ID);
          useSpaces.getState().hydrate([meta], DEFAULT_SPACE_ID);
          return;
        }

        const { spaces: cleanedSpaces, modified, mergedSpaceMap } =
          await sanitizeAndVerifySpaces(
            spaces,
            home,
            explicitDir ? null : launchCwd,
          );

        for (const [dupId] of mergedSpaceMap) {
          void deleteSpaceData(dupId);
        }

        let spacesChanged = modified;

        const restored: Tab[] = [];
        for (const [id, st] of states) {
          const targetSpaceId = mergedSpaceMap.get(id) ?? id;
          if (cleanedSpaces.some((s) => s.id === targetSpaceId)) {
            restored.push(...hydrateTabs(st.tabs, targetSpaceId, allocId));
          }
        }

        const mappedActiveId = activeId ? (mergedSpaceMap.get(activeId) ?? activeId) : null;
        let active =
          mappedActiveId && cleanedSpaces.some((s) => s.id === mappedActiveId)
            ? mappedActiveId
            : cleanedSpaces[0].id;

        if (explicitDir) {
          const normTarget = explicitDir
            .replace(/\\/g, "/")
            .replace(/\/+$/, "")
            .toLowerCase();
          const existing = cleanedSpaces.find((s) => {
            if (!s.root) return false;
            if (s.env && s.env.kind !== "local") return false;
            const normRoot = s.root
              .replace(/\\/g, "/")
              .replace(/\/+$/, "")
              .toLowerCase();
            return normRoot === normTarget;
          });

          if (existing) {
            active = existing.id;
          } else {
            const now = Date.now();
            const created: SpaceMeta = {
              id: newSpaceId(),
              name: folderNameFromPath(explicitDir),
              root: explicitDir,
              env: { kind: "local" },
              createdAt: now,
              updatedAt: now,
            };
            cleanedSpaces.push(created);
            active = created.id;
            spacesChanged = true;
          }
          void saveActiveId(active);
        }

        if (spacesChanged) {
          void saveSpacesList(cleanedSpaces);
        }

        setActiveSpaceForNewTabs(active);

        // Apply the space's env+home before the fresh-tab fallback and spawns
        // below; env is set synchronously so cwd resolution picks WSL vs local.
        const env = activeSpaceEnv(cleanedSpaces, active);
        const restoredHome = await adoptWorkspaceEnv(env);

        // Every space must never be empty, else its tab list shows nothing.
        for (const sp of cleanedSpaces) {
          if (!restored.some((t) => t.spaceId === sp.id)) {
            const spEnv = sp.env ?? { kind: "local" };
            const cwd =
              sp.id === active
                ? freshTabCwd(spEnv, restoredHome, launchCwd, home)
                : (sp.root ?? (spEnv.kind === "local" ? (launchCwd ?? home) : null));
            restored.push(freshTerminalTab(sp.id, cwd, allocId));
          }
        }

        await Promise.allSettled([
          ...uniqueCwds(restored).map((cwd) => native.workspaceAuthorize(cwd)),
          ...cleanedSpaces
            .map((s) => s.root)
            .filter((r): r is string => Boolean(r))
            .map((r) => native.workspaceAuthorize(r)),
        ]);

        const initialActiveIndex: Record<string, number> = {};
        for (const [id, st] of states)
          initialActiveIndex[id] = st.activeTabIndex;
        useSpaces.getState().hydrate(cleanedSpaces, active, initialActiveIndex);

        const inActive = restored.filter((t) => t.spaceId === active);
        const idx = states.get(active)?.activeTabIndex ?? 0;
        const activeTab = inActive[idx] ?? inActive[0] ?? restored[0];
        replaceTabs(restored, activeTab.id);
      } catch (e) {
        console.error("[terax] spaces boot failed:", e);
      } finally {
        markBooted();
      }
    })();
  }, [
    ready,
    launchCwd,
    home,
    allocId,
    replaceTabs,
    markBooted,
    setActiveSpaceForNewTabs,
    adoptWorkspaceEnv,
  ]);
}
