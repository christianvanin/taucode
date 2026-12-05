// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import type { SearchTarget } from "@/modules/header";
import { MAX_PANES_PER_TAB, type Tab } from "@/modules/tabs";
import { leafIds } from "@/modules/terminal";
import {
  Cancel01Icon,
  DashboardSquare01Icon,
  FileEditIcon,
  FileSearchIcon,
  Globe02Icon,
  HammerIcon,
  IncognitoIcon,
  KeyboardIcon,
  LayoutTwoColumnIcon,
  LayoutTwoRowIcon,
  PlayIcon,
  Search01Icon,
  Settings01Icon,
  SidebarLeftIcon,
  SourceCodeIcon,
  TerminalIcon,
  FolderUploadIcon,
  PackageIcon,
} from "@hugeicons/core-free-icons";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ExtensionRegistry } from "@/modules/extensions/ExtensionRegistry";
import { tStatic, type TranslationKey, type TranslationParams } from "@/modules/i18n";
import type { PaletteItem } from "./types";

export const COMMAND_GROUPS = [
  "General",
  "Spaces",
  "Tabs",
  "Panes",
  "Build",
  "Git",
  "Search",
  "View",
  "Extensions",
] as const;

export type CommandPaletteActionContext = {
  tabs: Tab[];
  activeId: number;
  searchTarget: SearchTarget;
  explorerRoot: string | null;
  home: string | null;
  openNewTab: () => void;
  openNewPrivate: () => void;
  openNewEditor: () => void;
  openNewPreview: () => void;
  openGitGraph: () => void;
  toggleSourceControl: () => void;
  closeActiveTabOrPane: () => void;
  splitPaneRight: () => void;
  splitPaneDown: () => void;
  focusSearch: () => void;
  focusExplorerSearch: () => void;
  toggleSidebar: () => void;
  openSettings: () => void;
  openKeyboardShortcuts: () => void;
  spaces: { id: string; name: string }[];
  activeSpaceId: string | null;
  openSpacesOverview: () => void;
  newSpace: () => void;
  switchSpace: (id: string) => void;
  openAntigravity: () => void;
  openAntigravitySettings?: () => void;
  openAiSettings?: () => void;
  compileProject?: () => void;
  runProject?: () => void;
  t?: (key: TranslationKey, params?: TranslationParams) => string;
};

const noop = () => {};

export function createCommandItems(
  ctx: CommandPaletteActionContext,
): PaletteItem[] {
  const tr = ctx.t ?? tStatic;
  const activeTab = ctx.tabs.find((tab) => tab.id === ctx.activeId);
  const activeTerminalTab = activeTab?.kind === "terminal" ? activeTab : null;
  const activePaneCount = activeTerminalTab
    ? leafIds(activeTerminalTab.paneTree).length
    : 0;
  const onlyOneTab = ctx.tabs.length < 2;
  const noWorkspaceRoot = !ctx.explorerRoot && !ctx.home;
  const splitDisabled = !activeTerminalTab
    ? tr("commandPalette.disabled.noTerminalTab")
    : activePaneCount >= MAX_PANES_PER_TAB
      ? tr("commandPalette.disabled.paneLimit")
      : undefined;
  const closeDisabled =
    onlyOneTab && activePaneCount < 2 ? tr("commandPalette.disabled.lastTab") : undefined;

  return [
    ...(ctx.compileProject
      ? [
          {
            id: "taucode.compile",
            title: tr("commandPalette.commands.compileProject"),
            group: "Build" as const,
            keywords: ["compile", "build", "taucode", "sh", "bat"],
            icon: HammerIcon,
            disabledReason: !ctx.explorerRoot ? tr("commandPalette.disabled.noProjectOpen") : undefined,
            run: ctx.compileProject,
          },
        ]
      : []),
    ...(ctx.runProject
      ? [
          {
            id: "taucode.run",
            title: tr("commandPalette.commands.runProject"),
            group: "Build" as const,
            keywords: ["run", "exec", "start", "taucode", "sh", "bat"],
            icon: PlayIcon,
            disabledReason: !ctx.explorerRoot ? tr("commandPalette.disabled.noProjectOpen") : undefined,
            run: ctx.runProject,
          },
        ]
      : []),
    {
      id: "antigravity.open",
      title: tr("commandPalette.commands.openAntigravity"),
      group: "View",
      keywords: ["ai", "antigravity", "agent", "chat"],
      icon: Settings01Icon,
      run: ctx.openAntigravity,
    },
    {
      id: "antigravity.openSettings",
      title: tr("commandPalette.commands.openAntigravitySettings"),
      group: "View",
      keywords: ["ai", "antigravity", "agent", "settings", "config"],
      icon: Settings01Icon,
      run: ctx.openAntigravitySettings || noop,
    },
    {
      id: "antigravity.skills",
      title: tr("commandPalette.commands.manageAiSkills"),
      group: "View",
      keywords: ["ai", "antigravity", "skills", "playbook", "runbook", "prompt"],
      icon: SourceCodeIcon,
      run: () => {
        if (ctx.openAiSettings) {
          ctx.openAiSettings();
        } else {
          ctx.openSettings();
        }
      },
    },
    {
      id: "antigravity.importSkills",
      title: tr("commandPalette.commands.importAiSkills"),
      group: "View",
      keywords: ["ai", "antigravity", "skills", "import", "load", "carica", "cartella", "zip", "pack"],
      icon: FolderUploadIcon,
      run: () => {
        if (ctx.openAiSettings) {
          ctx.openAiSettings();
        } else {
          ctx.openSettings();
        }
      },
    },

    {
      id: "settings.open",
      title: tr("commandPalette.commands.openSettings"),
      group: "General",
      keywords: ["preferences", "config"],
      icon: Settings01Icon,
      shortcutId: "settings.open",
      run: ctx.openSettings,
    },
    {
      id: "shortcuts.open",
      title: tr("commandPalette.commands.keyboardShortcuts"),
      group: "General",
      keywords: ["keys", "keybindings", "settings"],
      icon: KeyboardIcon,
      run: ctx.openKeyboardShortcuts,
    },
    {
      id: "spaces.overview",
      title: tr("commandPalette.commands.spacesOverview"),
      group: "Spaces",
      keywords: ["spaces", "sessions", "overview", "organize", "manage", "move"],
      icon: DashboardSquare01Icon,
      run: ctx.openSpacesOverview,
    },
    {
      id: "spaces.new",
      title: tr("commandPalette.commands.newSpace"),
      group: "Spaces",
      keywords: ["space", "session", "workspace", "group", "create"],
      icon: DashboardSquare01Icon,
      run: ctx.newSpace,
    },
    ...ctx.spaces.map((sp) => ({
      id: `spaces.switch.${sp.id}`,
      title: tr("commandPalette.commands.switchToSpace", { name: sp.name }),
      group: "Spaces" as const,
      keywords: ["space", "switch", "session", sp.name],
      icon: DashboardSquare01Icon,
      disabledReason:
        sp.id === ctx.activeSpaceId ? tr("commandPalette.disabled.currentSpace") : undefined,
      run: () => ctx.switchSpace(sp.id),
    })),
    {
      id: "tab.new",
      title: tr("commandPalette.commands.newTerminal"),
      group: "Tabs",
      keywords: ["shell", "terminal", "new tab"],
      icon: TerminalIcon,
      shortcutId: "tab.new",
      run: ctx.openNewTab,
    },
    {
      id: "tab.newPrivate",
      title: tr("commandPalette.commands.newPrivateTerminal"),
      group: "Tabs",
      keywords: ["privacy", "private", "incognito", "hidden from ai"],
      icon: IncognitoIcon,
      shortcutId: "tab.newPrivate",
      run: ctx.openNewPrivate,
    },
    {
      id: "tab.newEditor",
      title: tr("commandPalette.commands.newEditorTab"),
      group: "Tabs",
      keywords: ["file", "editor", "create"],
      icon: FileEditIcon,
      shortcutId: "tab.newEditor",
      disabledReason: noWorkspaceRoot ? tr("commandPalette.noWorkspaceRoot") : undefined,
      run: ctx.openNewEditor,
    },
    {
      id: "tab.newPreview",
      title: tr("commandPalette.commands.newWebPreview"),
      group: "Tabs",
      keywords: ["browser", "web", "localhost", "preview"],
      icon: Globe02Icon,
      shortcutId: "tab.newPreview",
      run: ctx.openNewPreview,
    },
    {
      id: "tab.close",
      title: tr("commandPalette.commands.closeTabOrPane"),
      group: "Tabs",
      keywords: ["close", "remove", "pane"],
      icon: Cancel01Icon,
      shortcutId: "tab.close",
      disabledReason: closeDisabled,
      run: ctx.closeActiveTabOrPane,
    },
    {
      id: "pane.splitRight",
      title: tr("commandPalette.commands.splitPaneRight"),
      group: "Panes",
      keywords: ["terminal", "pane", "split", "right", "column"],
      icon: LayoutTwoColumnIcon,
      shortcutId: "pane.splitRight",
      disabledReason: splitDisabled,
      run: ctx.splitPaneRight,
    },
    {
      id: "pane.splitDown",
      title: tr("commandPalette.commands.splitPaneDown"),
      group: "Panes",
      keywords: ["terminal", "pane", "split", "down", "row"],
      icon: LayoutTwoRowIcon,
      shortcutId: "pane.splitDown",
      disabledReason: splitDisabled,
      run: ctx.splitPaneDown,
    },
    {
      id: "git.graph",
      title: tr("commandPalette.commands.openGitGraph"),
      group: "Git",
      keywords: ["git", "graph", "history", "log", "commits"],
      icon: SourceCodeIcon,
      run: ctx.openGitGraph,
    },
    {
      id: "git.source",
      title: tr("commandPalette.commands.toggleSourceControl"),
      group: "Git",
      keywords: ["git", "source control", "changes", "staging", "diff"],
      icon: SourceCodeIcon,
      shortcutId: "pane.source",
      run: ctx.toggleSourceControl,
    },
    {
      id: "search.content",
      title: tr("commandPalette.commands.findContentInFiles"),
      group: "Search",
      keywords: ["grep", "ripgrep", "text", "contents", "search in files"],
      icon: FileSearchIcon,
      trailing: "#",
      run: noop,
    },
    {
      id: "history.open",
      title: tr("commandPalette.commands.searchCommandHistory"),
      group: "Search",
      keywords: ["history", "shell", "rerun", "previous commands"],
      icon: TerminalIcon,
      trailing: ">",
      run: noop,
    },
    {
      id: "search.focus",
      title: tr("commandPalette.commands.findInCurrentTab"),
      group: "Search",
      keywords: ["find", "terminal", "editor", "current"],
      icon: Search01Icon,
      shortcutId: "search.focus",
      disabledReason: ctx.searchTarget ? undefined : tr("commandPalette.disabled.noSearchableView"),
      run: ctx.focusSearch,
    },
    {
      id: "explorer.search",
      title: tr("commandPalette.commands.searchFilesByName"),
      group: "Search",
      keywords: ["explorer", "workspace", "file", "open"],
      icon: Search01Icon,
      shortcutId: "explorer.search",
      disabledReason: ctx.explorerRoot ? undefined : tr("commandPalette.noWorkspaceRoot"),
      run: ctx.focusExplorerSearch,
    },
    {
      id: "sidebar.toggle",
      title: tr("commandPalette.commands.toggleFileExplorer"),
      group: "View",
      keywords: ["sidebar", "files", "explorer"],
      icon: SidebarLeftIcon,
      shortcutId: "sidebar.toggle",
      run: ctx.toggleSidebar,
    },
    {
      id: "view.toggleFullscreen",
      title: tr("commandPalette.commands.toggleFullScreen"),
      group: "View",
      keywords: ["fullscreen", "schermo intero", "full", "screen", "f11"],
      icon: DashboardSquare01Icon,
      shortcutId: "view.toggleFullscreen",
      run: () => {
        void (async () => {
          try {
            const w = getCurrentWindow();
            const isFull = await w.isFullscreen();
            if (!isFull && (await w.isMaximized())) {
              await w.unmaximize();
            }
            const next = !isFull;
            if (next) {
              document.documentElement.dataset.fullscreen = "true";
              document.documentElement.dataset.maximized = "true";
            } else {
              delete document.documentElement.dataset.fullscreen;
              const isMax = await w.isMaximized();
              if (isMax) {
                document.documentElement.dataset.maximized = "true";
              } else {
                delete document.documentElement.dataset.maximized;
              }
            }
            await w.setFullscreen(next);
          } catch (err) {
            console.error("toggleFullscreen failed:", err);
          }
        })();
      },
    },
    ...ExtensionRegistry.getActiveCommands().map(({ extension, command }) => ({
      id: `ext.${extension.id}.${command.id}`,
      title: command.title,
      group: "Extensions" as const,
      keywords: ["extension", extension.id, extension.name, command.title],
      icon: PackageIcon,
      run: () => {
        window.dispatchEvent(
          new CustomEvent("taucode:extension-command", {
            detail: {
              extensionId: extension.id,
              commandId: command.id,
              action: command.action,
            },
          }),
        );
      },
    })),
  ];
}
