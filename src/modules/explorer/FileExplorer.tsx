// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import { Button } from "@/components/ui/button";
import { useTranslation } from "@/modules/i18n";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { useExtensionsStore } from "@/modules/extensions/store";
import { ExtensionRegistry } from "@/modules/extensions/ExtensionRegistry";
import { resolveExtensionText } from "@/modules/extensions/types";
import {
  AlertCircleIcon,
  Cancel01Icon,
  FileSearchIcon,
  Folder01Icon,
  Refresh01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import { ExplorerSearch, type ExplorerSearchHandle } from "./ExplorerSearch";
import { EntryRow, PendingRow, StatusRow, type RowActions } from "./TreeRow";
import { InlineInput } from "./InlineInput";
import {
  copyToClipboard,
  relativePath,
  revealInFinder,
} from "./lib/contextActions";
import { fileIconUrl, folderIconUrl } from "./lib/iconResolver";
import { COMPACT_CONTENT, COMPACT_ITEM } from "./lib/menuItemClass";
import { useExplorerDnd } from "./lib/useExplorerDnd";
import { useExplorerFileDrop } from "./lib/useExplorerFileDrop";
import { pasteFilesFromClipboard } from "./lib/useExplorerClipboard";
import { useFileTree, normalizeFsPath } from "./lib/useFileTree";
import { useGitStatus } from "./lib/useGitStatus";
import type { GitStatusCode } from "./lib/gitStatusUtils";
import { useGlobalShortcuts } from "@/modules/shortcuts";
import { usePreferencesStore } from "@/modules/settings/preferences";
import type { GitStatusSnapshot } from "@/lib/native";


function parentDir(path: string): string {
  const i = path.lastIndexOf("/");
  return i > 0 ? path.slice(0, i) : path;
}

export type FileExplorerHandle = {
  focus: () => void;
  isFocused: () => boolean;
  focusSearch: () => void;
  refresh: () => void;
};

type Props = {
  rootPath: string | null;
  activeFilePath?: string | null;
  onOpenFile: (path: string, pin?: boolean, line?: number) => void;
  onPathRenamed?: (from: string, to: string) => void;
  onPathDeleted?: (path: string) => void;
  onRevealInTerminal?: (path: string) => void;
  onOpenFolder?: () => void;
  onCloseFolder?: () => void;
  onSetProjectRoot?: (path: string) => void;
  onBrowseWsl?: () => void;
  gitStatus?: GitStatusSnapshot | null;
};

type Row =
  | {
      kind: "entry";
      key: string;
      path: string;
      name: string;
      isDir: boolean;
      isExpanded: boolean;
      depth: number;
      gitignored: boolean;
      gitStatusCode: GitStatusCode | null;
      isVirtual?: boolean;
    }
  | {
      kind: "rename";
      key: string;
      path: string;
      name: string;
      isDir: boolean;
      depth: number;
      gitignored: boolean;
      gitStatusCode: GitStatusCode | null;
      isVirtual?: boolean;
    }
  | { kind: "pending"; key: string; depth: number; pendingKind: "file" | "dir" }
  | { kind: "status"; key: string; depth: number; tone: "muted" | "error"; message: string };

const ROW_HEIGHT = 24;
const OVERSCAN = 8;

function basename(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : path;
}

function parentOf(path: string, fallback: string): string {
  const i = path.lastIndexOf("/");
  return i > 0 ? path.slice(0, i) : fallback;
}

function buildRows(
  rootPath: string,
  tree: ReturnType<typeof useFileTree>,
  lookup: (path: string) => GitStatusCode | null,
): { rows: Row[]; entryIndexByPath: Map<string, number> } {
  const normRoot = normalizeFsPath(rootPath);
  const rows: Row[] = [];
  const entryIndexByPath = new Map<string, number>();

  const walk = (parent: string, depth: number, parentIgnored: boolean) => {
    const normParent = normalizeFsPath(parent);
    const node = tree.nodes[normParent] ?? tree.nodes[parent];
    if (!node || node.status !== "loaded") return;
    for (const entry of node.entries) {
      const path = tree.joinPath(normParent, entry.name);
      const isDir = entry.kind === "dir";
      const expanded = isDir && tree.expanded.has(path);
      const isRenaming = tree.renaming === path;
      const gitignored = parentIgnored || entry.gitignored;
      const gitStatusCode = gitignored ? null : lookup(path);
      const isVirtual = entry.isVirtual === true;
      if (isRenaming) {
        rows.push({
          kind: "rename",
          key: `rename:${path}`,
          path,
          name: entry.name,
          isDir,
          depth,
          gitignored,
          gitStatusCode,
          isVirtual,
        });
      } else {
        entryIndexByPath.set(path, rows.length);
        rows.push({
          kind: "entry",
          key: path,
          path,
          name: entry.name,
          isDir,
          isExpanded: expanded,
          depth,
          gitignored,
          gitStatusCode,
          isVirtual,
        });
      }
      if (isDir && expanded) {
        const child = tree.nodes[path] ?? tree.nodes[normalizeFsPath(path)];
        if (tree.pendingCreate?.parentPath === path) {
          rows.push({
            kind: "pending",
            key: `pending:${path}`,
            depth: depth + 1,
            pendingKind: tree.pendingCreate.kind,
          });
        }
        if (child?.status === "loading") {
          rows.push({
            kind: "status",
            key: `loading:${path}`,
            depth: depth + 1,
            tone: "muted",
            message: "Loading…",
          });
        } else if (child?.status === "error") {
          rows.push({
            kind: "status",
            key: `error:${path}`,
            depth: depth + 1,
            tone: "error",
            message: child.message,
          });
        } else if (child?.status === "loaded") {
          walk(path, depth + 1, gitignored);
        }
      }
    }
  };

  walk(normRoot, 0, false);
  return { rows, entryIndexByPath };
}

export const FileExplorer = memo(
  forwardRef<FileExplorerHandle, Props>(function FileExplorer(
    {
      rootPath,
      activeFilePath,
      onOpenFile,
      onPathRenamed,
      onPathDeleted,
      onRevealInTerminal,
      onOpenFolder,
      onCloseFolder,
      onSetProjectRoot,
      onBrowseWsl,
      gitStatus,
    },
    ref,
  ) {
    const { t, language } = useTranslation();
    const installedExtensions = useExtensionsStore((s) => s.extensions);
    const normRoot = useMemo(
      () => (rootPath ? normalizeFsPath(rootPath) : null),
      [rootPath],
    );
    const tree = useFileTree(normRoot, { onPathRenamed, onPathDeleted });
    const gitDecorations = usePreferencesStore((s) => s.explorerGitDecorations);
    const { lookup: lookupGitStatus } = useGitStatus(
      normRoot,
      gitDecorations ? gitStatus : null,
      gitDecorations,
    );
    const [selectedPath, setSelectedPath] = useState<string | null>(null);
    const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set());
    const [isSearchOpen, setIsSearchOpen] = useState(false);
    const [searchMode, setSearchMode] = useState<"files" | "content">("files");
    const [isSearchActive, setIsSearchActive] = useState(false);
    const searchRef = useRef<ExplorerSearchHandle>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    const { rows, entryIndexByPath } = useMemo(() => {
      if (!normRoot) return { rows: [] as Row[], entryIndexByPath: new Map<string, number>() };
      return buildRows(normRoot, tree, lookupGitStatus);
    }, [
      normRoot,
      tree.nodes,
      tree.expanded,
      tree.renaming,
      tree.pendingCreate,
      lookupGitStatus,
    ]);

    const rowActions = useMemo<RowActions>(
      () => ({
        toggle: tree.toggle,
        beginRename: tree.beginRename,
        commitRename: tree.commitRename,
        cancelRename: tree.cancelRename,
      }),
      [tree.toggle, tree.beginRename, tree.commitRename, tree.cancelRename],
    );
    const renameInProgress =
      tree.renaming !== null || tree.pendingCreate !== null;

    const [menuTarget, setMenuTarget] = useState<{
      path: string;
      name: string;
      isDir: boolean;
      isVirtual?: boolean;
    } | null>(null);
    const extensionContextMenus = useMemo(() => {
      if (!menuTarget || menuTarget.isVirtual) return [];
      return ExtensionRegistry.getContextMenuItemsForTarget(
        menuTarget.path,
        menuTarget.isDir,
        installedExtensions,
      );
    }, [menuTarget, installedExtensions]);

    const [disabledExtMenuItems, setDisabledExtMenuItems] = useState<Record<string, boolean>>({});
    useEffect(() => {
      setDisabledExtMenuItems({});
      if (!menuTarget || menuTarget.isVirtual || extensionContextMenus.length === 0) {
        return;
      }
      const requestId = `ctx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const onState = (ev: Event) => {
        const detail = (ev as CustomEvent<{
          requestId: string;
          extensionId: string;
          disabled: Record<string, boolean>;
        }>).detail;
        if (!detail || detail.requestId !== requestId || !detail.disabled) return;
        setDisabledExtMenuItems((prev) => {
          const next = { ...prev };
          for (const [itemId, isDisabled] of Object.entries(detail.disabled)) {
            next[`${detail.extensionId}:${itemId}`] = Boolean(isDisabled);
          }
          return next;
        });
      };
      window.addEventListener("taucode:extension-context-state", onState);

      const byExtension = new Map<string, Array<{ id: string; params?: Record<string, unknown> }>>();
      for (const entry of extensionContextMenus) {
        const list = byExtension.get(entry.extension.id) ?? [];
        list.push({ id: entry.item.id, params: entry.item.params });
        byExtension.set(entry.extension.id, list);
      }
      for (const [extensionId, items] of byExtension.entries()) {
        window.dispatchEvent(
          new CustomEvent("taucode:extension-context-evaluate", {
            detail: {
              requestId,
              extensionId,
              filePath: menuTarget.path,
              isDir: menuTarget.isDir,
              items,
            },
          }),
        );
      }

      return () => {
        window.removeEventListener("taucode:extension-context-state", onState);
      };
    }, [menuTarget, extensionContextMenus]);

    const groupedExtensionMenus = useMemo(() => {
      const topLevel: typeof extensionContextMenus = [];
      const submenus = new Map<string, { label: string; items: typeof extensionContextMenus }>();
      for (const entry of extensionContextMenus) {
        const subKey = entry.item.submenu?.trim();
        if (subKey) {
          const existing = submenus.get(subKey);
          if (existing) {
            existing.items.push(entry);
          } else {
            const label = resolveExtensionText(
              subKey,
              entry.item.submenuI18n ??
                (entry.item as { submenu_i18n?: Record<string, string> }).submenu_i18n,
              language,
            );
            submenus.set(subKey, { label, items: [entry] });
          }
        } else {
          topLevel.push(entry);
        }
      }
      return { topLevel, submenus: Array.from(submenus.entries()) };
    }, [extensionContextMenus, language]);

    const triggerExtensionContextMenu = useCallback(
      (
        entry: (typeof extensionContextMenus)[number],
        target: NonNullable<typeof menuTarget>,
      ) => {
        window.dispatchEvent(
          new CustomEvent("taucode:extension-command", {
            detail: {
              extensionId: entry.extension.id,
              commandId: entry.item.id,
              action: entry.item.action,
              context: {
                filePath: target.path,
                isDir: target.isDir,
                workspaceRoot: normRoot,
                params: entry.item.params,
              },
            },
          }),
        );
      },
      [normRoot],
    );
    const [deleteConfirm, setDeleteConfirm] = useState(false);
    // Bumped on every right-click so the menu content remounts and the popper
    // re-anchors to the new cursor (floating-ui won't reposition on an anchor
    // change alone, only on scroll/resize).
    const [menuNonce, setMenuNonce] = useState(0);

    const entryPaths = useMemo<string[]>(() => {
      const out: string[] = [];
      for (const row of rows) if (row.kind === "entry") out.push(row.path);
      return out;
    }, [rows]);

    const isDirAt = useCallback(
      (path: string): boolean | undefined => {
        const idx = entryIndexByPath.get(path);
        const row = idx !== undefined ? rows[idx] : undefined;
        return row?.kind === "entry" ? row.isDir : undefined;
      },
      [entryIndexByPath, rows],
    );
    const pruneDescendantPaths = useCallback((paths: string[]) => {
      const sorted = [...paths].sort((a, b) => a.length - b.length);
      const out: string[] = [];
      for (const p of sorted) {
        if (!out.some((parent) => p === parent || p.startsWith(`${parent}/`))) {
          out.push(p);
        }
      }
      return out;
    }, []);

    const selectSingle = useCallback((path: string | null) => {
      setSelectedPath(path);
      setSelectedPaths(path ? new Set([path]) : new Set());
    }, []);

    const handleSelectPath = useCallback(
      (path: string, event?: React.MouseEvent) => {
        if (event && (event.ctrlKey || event.metaKey)) {
          setSelectedPaths((prev) => {
            const next = new Set(prev);
            if (selectedPath && next.size === 0) next.add(selectedPath);
            if (next.has(path)) {
              next.delete(path);
              const fallback = next.size > 0 ? Array.from(next)[next.size - 1] : null;
              setSelectedPath(fallback);
            } else {
              next.add(path);
              setSelectedPath(path);
            }
            return next;
          });
          return;
        }
        if (event?.shiftKey && selectedPath) {
          const a = entryPaths.indexOf(selectedPath);
          const b = entryPaths.indexOf(path);
          if (a >= 0 && b >= 0) {
            const [lo, hi] = a <= b ? [a, b] : [b, a];
            setSelectedPaths(new Set(entryPaths.slice(lo, hi + 1)));
            setSelectedPath(path);
            return;
          }
        }
        selectSingle(path);
      },
      [entryPaths, selectedPath, selectSingle],
    );

    const dnd = useExplorerDnd({
      rootPath: rootPath ?? "",
      isDir: isDirAt,
      onMove: tree.movePath,
      getDragPaths: (source) =>
        selectedPaths.has(source) && selectedPaths.size > 1
          ? pruneDescendantPaths(Array.from(selectedPaths))
          : [source],
      onMoveMany: async (sources, toDir) => {
        const clean = pruneDescendantPaths(sources);
        for (const s of clean) {
          await tree.movePath(s, toDir);
        }
        setSelectedPaths(new Set());
        setSelectedPath(null);
      },
    });

    const fileDrop = useExplorerFileDrop({
      rootPath,
      isDir: isDirAt,
      onCopied: tree.refresh,
    });


    const handlePasteFiles = useCallback(
      async (explicitTargetDir?: string | null) => {
        let targetDir = explicitTargetDir;
        if (!targetDir) {
          if (selectedPath) {
            targetDir = isDirAt(selectedPath) ? selectedPath : parentDir(selectedPath);
          } else {
            targetDir = normRoot || rootPath;
          }
        }
        if (!targetDir) return false;

        return await pasteFilesFromClipboard(targetDir, (dest, created) => {
          if (dest && !tree.expanded.has(dest)) {
            tree.expand(dest);
          }
          tree.refresh(dest);
          if (created && created.length > 0) {
            const first = normalizeFsPath(created[0]);
            setSelectedPath(first);
          }
        });
      },
      [selectedPath, isDirAt, normRoot, rootPath, tree],
    );

    // Global paste listener when focused on explorer / outside monaco editor
    useEffect(() => {
      const handleWindowPaste = (e: ClipboardEvent) => {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable ||
            target.closest(".monaco-editor") ||
            target.closest(".xterm"))
        ) {
          return;
        }
        void handlePasteFiles();
      };

      window.addEventListener("paste", handleWindowPaste);
      return () => window.removeEventListener("paste", handleWindowPaste);
    }, [handlePasteFiles]);

    const dropTargetDir = dnd.dropTargetDir ?? fileDrop.externalTargetDir;
    const rootIsDropTarget = dropTargetDir != null && dropTargetDir === rootPath;
    useEffect(() => {
      if (!dropTargetDir || dropTargetDir === rootPath) return;
      if (tree.expanded.has(dropTargetDir)) return;
      const id = window.setTimeout(() => tree.expand(dropTargetDir), 700);
      return () => window.clearTimeout(id);
    }, [dropTargetDir, rootPath, tree.expanded, tree.expand]);

    useEffect(() => {
      if (selectedPath && !entryIndexByPath.has(selectedPath)) {
        setSelectedPath(null);
      }
      setSelectedPaths((prev) => {
        if (prev.size === 0) return prev;
        let changed = false;
        const next = new Set<string>();
        for (const p of prev) {
          if (entryIndexByPath.has(p)) next.add(p);
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, [entryIndexByPath, selectedPath]);

    const virtualizer = useVirtualizer({
      count: rows.length,
      getScrollElement: () => scrollRef.current,
      estimateSize: () => ROW_HEIGHT,
      overscan: OVERSCAN,
      getItemKey: (index) => rows[index]?.key ?? index,
    });

    const scrollEntryIntoView = useCallback(
      (path: string) => {
        const index = entryIndexByPath.get(path);
        if (index === undefined) return;
        virtualizer.scrollToIndex(index, { align: "auto" });
      },
      [entryIndexByPath, virtualizer],
    );

    const lastSyncedActivePathRef = useRef<string | null>(null);
    useEffect(() => {
      if (!activeFilePath || activeFilePath === lastSyncedActivePathRef.current) {
        return;
      }
      if (!entryIndexByPath.has(activeFilePath)) return;
      lastSyncedActivePathRef.current = activeFilePath;
      selectSingle(activeFilePath);
      requestAnimationFrame(() => scrollEntryIntoView(activeFilePath));
    }, [activeFilePath, entryIndexByPath, scrollEntryIntoView, selectSingle]);

    useImperativeHandle(
      ref,
      () => ({
        focus: () => {
          containerRef.current?.focus();
          if (!selectedPath && entryPaths.length > 0) {
            const first = entryPaths[0];
            selectSingle(first);
            requestAnimationFrame(() => scrollEntryIntoView(first));
          }
        },
        isFocused: () => {
          const c = containerRef.current;
          if (!c) return false;
          const active = document.activeElement;
          return active instanceof Node && c.contains(active);
        },
        focusSearch: () => {
          setIsSearchOpen(true);
          searchRef.current?.focus();
        },
        refresh: () => {
          tree.refresh();
        },
      }),
      [entryPaths, scrollEntryIntoView, selectedPath, rootPath, tree],
    );

    useGlobalShortcuts({
      "explorer.search": () => {
        if (searchRef.current?.isFocused()) {
          setIsSearchOpen(false);
          return;
        }
        setIsSearchOpen(true);
        searchRef.current?.focus();
      },
    });

    if (!normRoot) {
      return (
        <div
          ref={containerRef}
          className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center outline-none select-none"
          tabIndex={0}
        >
          <div className="flex size-12 items-center justify-center rounded-2xl border border-border/60 bg-card text-muted-foreground shadow-sm">
            <HugeiconsIcon icon={Folder01Icon} size={22} strokeWidth={1.5} />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold text-foreground">
              {t("explorer.noFolderOpened")}
            </h3>
            <p className="max-w-[220px] text-xs leading-relaxed text-muted-foreground">
              {t("explorer.noFolderOpenedDesc")}
            </p>
          </div>
          <Button
            onClick={onOpenFolder}
            variant="secondary"
            size="sm"
            className="mt-1 h-8 gap-1.5 px-3 text-xs font-medium border border-border/60 shadow-xs hover:bg-accent hover:text-accent-foreground cursor-pointer"
          >
            <HugeiconsIcon icon={Folder01Icon} size={14} strokeWidth={2} />
            {t("explorer.openFolder")}
          </Button>
        </div>
      );
    }

    const root = (normRoot ? tree.nodes[normRoot] : undefined) ?? (rootPath ? tree.nodes[rootPath] : undefined);
    const pendingAtRoot =
      (normRoot && tree.pendingCreate?.parentPath === normRoot) ||
      (rootPath && tree.pendingCreate?.parentPath === rootPath)
        ? tree.pendingCreate
        : null;

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (tree.renaming || tree.pendingCreate || isSearchOpen) return;
      const target = e.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
      )
        return;
      if (entryPaths.length === 0) return;

      const currentIdx = selectedPath ? entryPaths.indexOf(selectedPath) : -1;
      const move = (next: number) => {
        const clamped = Math.max(0, Math.min(entryPaths.length - 1, next));
        const path = entryPaths[clamped];
        selectSingle(path);
        requestAnimationFrame(() => scrollEntryIntoView(path));
      };

      switch (e.key) {
        case "Escape":
          if (selectedPaths.size > 1) {
            e.preventDefault();
            selectSingle(selectedPath);
          }
          break;
        case "ArrowDown":
          e.preventDefault();
          move(currentIdx < 0 ? 0 : currentIdx + 1);
          break;
        case "ArrowUp":
          e.preventDefault();
          move(currentIdx < 0 ? entryPaths.length - 1 : currentIdx - 1);
          break;
        case "ArrowRight": {
          if (currentIdx < 0) return;
          e.preventDefault();
          const path = entryPaths[currentIdx];
          const idx = entryIndexByPath.get(path);
          if (idx === undefined) break;
          const row = rows[idx];
          if (row.kind !== "entry") break;
          if (row.isDir) {
            if (!row.isExpanded) tree.toggle(row.path);
            else move(currentIdx + 1);
          }
          break;
        }
        case "ArrowLeft": {
          if (currentIdx < 0) return;
          e.preventDefault();
          const path = entryPaths[currentIdx];
          const idx = entryIndexByPath.get(path);
          if (idx === undefined) break;
          const row = rows[idx];
          if (row.kind !== "entry") break;
          if (row.isDir && row.isExpanded) {
            tree.toggle(row.path);
          } else {
            const parent = row.path.slice(0, row.path.lastIndexOf("/"));
            if (parent && parent !== rootPath) setSelectedPath(parent);
          }
          break;
        }
        case "F2": {
          if (currentIdx < 0) return;
          e.preventDefault();
          const path = entryPaths[currentIdx];
          if (path) tree.beginRename(path);
          break;
        }
        case "v":
        case "V": {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            void handlePasteFiles();
          }
          break;
        }
        case "Enter": {
          if (currentIdx < 0) return;
          e.preventDefault();
          const path = entryPaths[currentIdx];
          const idx = entryIndexByPath.get(path);
          if (idx === undefined) break;
          const row = rows[idx];
          if (row.kind !== "entry") break;
          if (row.isDir) tree.toggle(row.path);
          else onOpenFile(row.path);
          break;
        }
      }
    };

    const renderRow = (row: Row) => {
      switch (row.kind) {
        case "entry":
        case "rename": {
          return (
            <EntryRow
              path={row.path}
              name={row.name}
              isDir={row.isDir}
              isVirtual={row.isVirtual}
              isExpanded={row.kind === "entry" ? row.isExpanded : false}
              depth={row.depth}
              actions={rowActions}
              renameInProgress={renameInProgress}
              isSelected={selectedPaths.has(row.path) || selectedPath === row.path}
              isRenaming={row.kind === "rename"}
              isDropTarget={dropTargetDir === row.path}
              onOpenFile={onOpenFile}
              onSelectPath={handleSelectPath}
              onSetProjectRoot={onSetProjectRoot}
              gitStatusCode={row.gitStatusCode}
              gitignored={gitDecorations && row.gitignored}
            />
          );
        }
        case "pending":
          return (
            <PendingRow
              depth={row.depth}
              kind={row.pendingKind}
              onCommit={tree.commitCreate}
              onCancel={tree.cancelCreate}
            />
          );
        case "status":
          return (
            <StatusRow depth={row.depth} message={row.message} tone={row.tone} />
          );
      }
    };

    return (
      <div
        ref={containerRef}
        className="flex h-full flex-col outline-none"
        tabIndex={0}
        onKeyDown={handleKeyDown}
      >
        <div className="flex h-8 shrink-0 items-center gap-1 border-b border-border/60 px-2">
          <span
            className="flex flex-1 items-center truncate text-xs font-medium text-foreground/80"
            title={normRoot}
          >
            <img
              src={folderIconUrl(basename(normRoot), false)}
              alt=""
              height={15}
              width={15}
              className="mx-1.5"
            />
            {normRoot === "/" ? (t("explorer.browseWsl") || "WSL Filesystem") : basename(normRoot)}
          </span>

          <div className="flex items-center gap-0.5">
            {/* 1) Ricerca file */}
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "size-6 text-muted-foreground hover:text-foreground",
                isSearchOpen && searchMode === "files" && "bg-accent text-foreground",
              )}
              onClick={() => {
                if (isSearchOpen && searchMode === "files") {
                  setIsSearchOpen(false);
                } else {
                  setSearchMode("files");
                  setIsSearchOpen(true);
                }
              }}
              title="Search files by name"
              aria-label="Search files by name"
            >
              <HugeiconsIcon icon={Search01Icon} size={13} strokeWidth={2} />
            </Button>

            {/* 2) Ricerca testo dentro file */}
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                "size-6 text-muted-foreground hover:text-foreground",
                isSearchOpen && searchMode === "content" && "bg-accent text-foreground",
              )}
              onClick={() => {
                if (isSearchOpen && searchMode === "content") {
                  setIsSearchOpen(false);
                } else {
                  setSearchMode("content");
                  setIsSearchOpen(true);
                }
              }}
              title="Search text in files"
              aria-label="Search text in files"
            >
              <HugeiconsIcon icon={FileSearchIcon} size={13} strokeWidth={2} />
            </Button>

            {/* 3) Cambia folder */}
            {onOpenFolder && (
              <Button
                variant="ghost"
                size="icon"
                className="size-6 text-muted-foreground hover:text-foreground"
                onClick={onOpenFolder}
                title="Change folder"
                aria-label="Change folder"
              >
                <HugeiconsIcon icon={Folder01Icon} size={13} strokeWidth={2} />
              </Button>
            )}

            {/* Sfoglia filesystem WSL */}
            {onBrowseWsl && normRoot !== "/" && (
              <Button
                variant="ghost"
                size="icon"
                className="size-6 text-muted-foreground hover:text-foreground"
                onClick={onBrowseWsl}
                title={t("explorer.browseWsl")}
                aria-label={t("explorer.browseWsl")}
              >
                <HugeiconsIcon icon={Folder01Icon} size={13} strokeWidth={2} />
              </Button>
            )}

            {/* 4) Refresh */}
            <Button
              variant="ghost"
              size="icon"
              className="size-6 text-muted-foreground hover:text-foreground"
              onClick={() => tree.refresh()}
              title="Refresh"
              aria-label="Refresh"
            >
              <HugeiconsIcon icon={Refresh01Icon} size={12} strokeWidth={2} />
            </Button>

            {/* 5) Close folder */}
            {onCloseFolder && (
              <Button
                variant="ghost"
                size="icon"
                className="size-6 text-muted-foreground hover:text-foreground"
                onClick={onCloseFolder}
                title="Close folder"
                aria-label="Close folder"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={12} strokeWidth={2} />
              </Button>
            )}
          </div>
        </div>

        <ExplorerSearch
          ref={searchRef}
          rootPath={normRoot}
          mode={searchMode}
          onOpenFile={onOpenFile}
          open={isSearchOpen}
          onRequestClose={() => setIsSearchOpen(false)}
          onActiveChange={setIsSearchActive}
          onRevealInTerminal={onRevealInTerminal}
        />

        {!isSearchActive ? (
          <ContextMenu
            onOpenChange={(open) => {
              if (!open) setDeleteConfirm(false);
            }}
          >
            <ContextMenuTrigger asChild>
              <div
                ref={scrollRef}
                data-explorer-drop=""
                className={cn(
                  "min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable]",
                  rootIsDropTarget &&
                    "rounded-sm ring-1 ring-inset ring-primary/50",
                )}
                onPointerDown={dnd.onPointerDown}
                onClickCapture={dnd.onClickCapture}
                onContextMenuCapture={(e) => {
                  const el = (e.target as HTMLElement).closest<HTMLElement>(
                    "[data-fs-path]",
                  );
                  const path = el?.getAttribute("data-fs-path") ?? null;
                  const idx =
                    path != null ? entryIndexByPath.get(path) : undefined;
                  const row = idx !== undefined ? rows[idx] : undefined;
                  if (row && row.kind === "entry") {
                    if (!selectedPaths.has(row.path)) {
                      selectSingle(row.path);
                    }
                    setMenuTarget({
                      path: row.path,
                      name: row.name,
                      isDir: row.isDir,
                      isVirtual: row.isVirtual,
                    });
                  } else {
                    setMenuTarget(null);
                  }
                  setDeleteConfirm(false);
                  setMenuNonce((n) => n + 1);
                }}
              >
                {pendingAtRoot ? (
                  <div
                    className="flex h-6 w-full min-w-0 items-center gap-2 px-1.5 text-[13px]"
                    style={{ paddingLeft: 6 }}
                  >
                    <span className="size-3.5 shrink-0" />
                    <img
                      src={
                        pendingAtRoot.kind === "dir"
                          ? folderIconUrl("", false)
                          : fileIconUrl("untitled")
                      }
                      alt=""
                      className="size-4 shrink-0 opacity-70"
                    />
                    <InlineInput
                      initial=""
                      placeholder={
                        pendingAtRoot.kind === "dir" ? t("explorer.newFolder") : t("explorer.newFile")
                      }
                      onCommit={tree.commitCreate}
                      onCancel={tree.cancelCreate}
                    />
                  </div>
                ) : null}
                {root?.status === "loading" && (
                  <div className="px-3 py-2 text-[11px] text-muted-foreground">
                    Loading…
                  </div>
                )}
                {root?.status === "error" && (
                  <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center select-none">
                    <div className="flex size-10 items-center justify-center rounded-xl border border-destructive/30 bg-destructive/10 text-destructive shadow-sm">
                      <HugeiconsIcon
                        icon={AlertCircleIcon}
                        size={20}
                        strokeWidth={1.5}
                      />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-xs font-semibold text-foreground">
                        Folder unavailable
                      </h3>
                      <p className="max-w-[220px] text-[11px] leading-relaxed text-muted-foreground break-words">
                        {root.message}
                      </p>
                    </div>
                    <div className="flex flex-col gap-1.5 w-full max-w-[180px] pt-1">
                      <Button
                        onClick={onOpenFolder}
                        variant="secondary"
                        size="sm"
                        className="h-7 text-xs font-medium border border-border/60 shadow-xs hover:bg-accent hover:text-accent-foreground cursor-pointer"
                      >
                        <HugeiconsIcon
                          icon={Folder01Icon}
                          size={13}
                          strokeWidth={2}
                          className="mr-1.5"
                        />
                        Open Folder
                      </Button>
                      {onCloseFolder && (
                        <Button
                          onClick={onCloseFolder}
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs text-muted-foreground hover:text-foreground"
                        >
                          Close Folder
                        </Button>
                      )}
                    </div>
                  </div>
                )}
                {root?.status === "loaded" ? (
                  <div
                    style={{
                      height: virtualizer.getTotalSize(),
                      position: "relative",
                      width: "100%",
                    }}
                  >
                    {virtualizer.getVirtualItems().map((virtualRow) => {
                      const row = rows[virtualRow.index];
                      if (!row) return null;
                      return (
                        <div
                          key={virtualRow.key}
                          data-virtual-row-index={virtualRow.index}
                          style={{
                            position: "absolute",
                            top: 0,
                            left: 0,
                            width: "100%",
                            height: virtualRow.size,
                            transform: `translateY(${virtualRow.start}px)`,
                          }}
                        >
                          {renderRow(row)}
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </ContextMenuTrigger>
            <ContextMenuContent
              key={menuNonce}
              className={COMPACT_CONTENT}
              onCloseAutoFocus={(e) => {
                if (tree.renaming || tree.pendingCreate) e.preventDefault();
              }}
            >
              {menuTarget ? (() => {
                const actionPaths =
                  selectedPaths.has(menuTarget.path) && selectedPaths.size > 1
                    ? Array.from(selectedPaths)
                    : [menuTarget.path];
                const isMulti = actionPaths.length > 1;
                return (
                <>
                  {!menuTarget.isDir && (
                    <ContextMenuItem
                      className={COMPACT_ITEM}
                      onSelect={() => onOpenFile(menuTarget.path, true)}
                    >
                      Open
                    </ContextMenuItem>
                  )}
                  {(groupedExtensionMenus.topLevel.length > 0 ||
                    groupedExtensionMenus.submenus.length > 0) && (
                    <>
                      <ContextMenuSeparator />
                      {groupedExtensionMenus.topLevel.map((entry) => {
                        const label = resolveExtensionText(
                          entry.item.title,
                          entry.item.titleI18n ??
                            (entry.item as { title_i18n?: Record<string, string> }).title_i18n,
                          language,
                        );
                        const itemKey = `${entry.extension.id}:${entry.item.id}`;
                        return (
                          <ContextMenuItem
                            key={itemKey}
                            className={COMPACT_ITEM}
                            disabled={Boolean(disabledExtMenuItems[itemKey])}
                            onSelect={() =>
                              triggerExtensionContextMenu(entry, menuTarget)
                            }
                          >
                            {label}
                          </ContextMenuItem>
                        );
                      })}
                      {groupedExtensionMenus.submenus.map(([subKey, group]) => (
                        <ContextMenuSub key={`ext-sub:${subKey}`}>
                          <ContextMenuSubTrigger className={COMPACT_ITEM}>
                            {group.label}
                          </ContextMenuSubTrigger>
                          <ContextMenuSubContent className={COMPACT_CONTENT}>
                            {group.items.map((entry) => {
                              const label = resolveExtensionText(
                                entry.item.title,
                                entry.item.titleI18n ??
                                  (entry.item as { title_i18n?: Record<string, string> }).title_i18n,
                                language,
                              );
                              const itemKey = `${entry.extension.id}:${entry.item.id}`;
                              return (
                                <ContextMenuItem
                                  key={itemKey}
                                  className={COMPACT_ITEM}
                                  disabled={Boolean(disabledExtMenuItems[itemKey])}
                                  onSelect={() =>
                                    triggerExtensionContextMenu(entry, menuTarget)
                                  }
                                >
                                  {label}
                                </ContextMenuItem>
                              );
                            })}
                          </ContextMenuSubContent>
                        </ContextMenuSub>
                      ))}
                    </>
                  )}
                  {menuTarget.isDir && !menuTarget.isVirtual && onRevealInTerminal && (
                    <ContextMenuItem
                      className={COMPACT_ITEM}
                      onSelect={() => onRevealInTerminal(menuTarget.path)}
                    >
                      Open in Terminal
                    </ContextMenuItem>
                  )}
                  {menuTarget.isDir && !menuTarget.isVirtual && onSetProjectRoot && (
                    <ContextMenuItem
                      className={COMPACT_ITEM}
                      onSelect={() => onSetProjectRoot(menuTarget.path)}
                    >
                      {t("explorer.openAsProject")}
                    </ContextMenuItem>
                  )}
                  {!menuTarget.isVirtual && (
                    <ContextMenuItem
                      className={COMPACT_ITEM}
                      onSelect={() => void revealInFinder(menuTarget.path)}
                    >
                      Reveal in Finder
                    </ContextMenuItem>
                  )}
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    className={COMPACT_ITEM}
                    onSelect={() =>
                      tree.beginCreate(
                        menuTarget.isDir
                          ? menuTarget.path
                          : parentOf(menuTarget.path, normRoot),
                        "file",
                      )
                    }
                  >
                    {t("explorer.newFile")}
                  </ContextMenuItem>
                  <ContextMenuItem
                    className={COMPACT_ITEM}
                    onSelect={() =>
                      tree.beginCreate(
                        menuTarget.isDir
                          ? menuTarget.path
                          : parentOf(menuTarget.path, normRoot),
                        "dir",
                      )
                    }
                  >
                    {t("explorer.newFolder")}
                  </ContextMenuItem>
                  {!isMulti && (
                    <>
                      <ContextMenuSeparator />
                      <ContextMenuItem
                        className={COMPACT_ITEM}
                        onSelect={() => tree.beginRename(menuTarget.path)}
                      >
                        {t("explorer.rename")}
                      </ContextMenuItem>
                    </>
                  )}
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    className={COMPACT_ITEM}
                    onSelect={() => void copyToClipboard(actionPaths.join("\n"))}
                  >
                    {isMulti
                      ? `${t("explorer.copyPath")} (${actionPaths.length})`
                      : t("explorer.copyPath")}
                  </ContextMenuItem>
                  <ContextMenuItem
                    className={COMPACT_ITEM}
                    onSelect={() =>
                      void copyToClipboard(
                        actionPaths
                          .map((p) => relativePath(normRoot, p))
                          .join("\n"),
                      )
                    }
                  >
                    {isMulti
                      ? `${t("explorer.copyRelativePath")} (${actionPaths.length})`
                      : t("explorer.copyRelativePath")}
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    className={COMPACT_ITEM}
                    variant="destructive"
                    onSelect={(e) => {
                      if (deleteConfirm) {
                        const targets = pruneDescendantPaths(actionPaths);
                        void (async () => {
                          for (const p of targets) {
                            await tree.deletePath(p);
                          }
                          setSelectedPaths(new Set());
                          setSelectedPath(null);
                        })();
                      } else {
                        // Keep the menu open on the first click so the user
                        // can confirm; let it close normally on the second.
                        e.preventDefault();
                        setDeleteConfirm(true);
                      }
                    }}
                  >
                    {deleteConfirm
                      ? isMulti
                        ? `${t("explorer.confirmDelete")} (${actionPaths.length})`
                        : t("explorer.confirmDelete")
                      : isMulti
                        ? `${t("explorer.delete")} (${actionPaths.length})`
                        : t("explorer.delete")}
                  </ContextMenuItem>
                </>
                );
              })() : (
                <>
                  {onRevealInTerminal && (
                    <ContextMenuItem
                      className={COMPACT_ITEM}
                      onSelect={() => onRevealInTerminal(normRoot)}
                    >
                      {t("explorer.openInTerminal")}
                    </ContextMenuItem>
                  )}
                  <ContextMenuItem
                    className={COMPACT_ITEM}
                    onSelect={() => void revealInFinder(normRoot)}
                  >
                    {t("explorer.revealInExplorer")}
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    className={COMPACT_ITEM}
                    onSelect={() => tree.beginCreate(normRoot, "file")}
                  >
                    {t("explorer.newFile")}
                  </ContextMenuItem>
                  <ContextMenuItem
                    className={COMPACT_ITEM}
                    onSelect={() => tree.beginCreate(normRoot, "dir")}
                  >
                    {t("explorer.newFolder")}
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem
                    className={COMPACT_ITEM}
                    onSelect={() => void copyToClipboard(normRoot)}
                  >
                    {t("explorer.copyPath")}
                  </ContextMenuItem>
                  <ContextMenuItem
                    className={COMPACT_ITEM}
                    onSelect={() => tree.refresh(normRoot)}
                  >
                    {t("explorer.refresh")}
                  </ContextMenuItem>
                  {onCloseFolder && (
                    <>
                      <ContextMenuSeparator />
                      <ContextMenuItem
                        className={COMPACT_ITEM}
                        onSelect={onCloseFolder}
                      >
                        {t("explorer.closeFolder")}
                      </ContextMenuItem>
                    </>
                  )}
                </>
              )}
            </ContextMenuContent>
          </ContextMenu>
        ) : null}

        {dnd.dragLabel ? (
          <div
            ref={dnd.ghostRef}
            className="pointer-events-none fixed left-0 top-0 z-50 flex items-center gap-1.5 rounded-sm border border-border/70 bg-card/95 px-2 py-1 text-[12px] text-foreground shadow-md"
          >
            {dnd.dragLabel}
          </div>
        ) : null}
      </div>
    );
  }),
);
