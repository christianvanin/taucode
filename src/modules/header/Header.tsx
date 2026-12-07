// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import { Button } from "@/components/ui/button";
import { WindowControls } from "@/components/WindowControls";
import { IS_MAC, USE_CUSTOM_WINDOW_CONTROLS } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/modules/i18n";
import type { Tab } from "@/modules/tabs";
import { TabBar } from "@/modules/tabs";
import {
  CommandIcon,
  HammerIcon,
  PackageIcon,
  PlayIcon,
  Settings01Icon,
  SidebarLeftIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { ExtensionRegistry } from "@/modules/extensions/ExtensionRegistry";
import { useExtensionsStore } from "@/modules/extensions/store";
import { useExtensionOverlayStore } from "@/modules/extensions/overlayStore";
import { getExtensionIconPath } from "@/modules/extensions/types";
import { useTheme } from "@/modules/theme";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  SearchInline,
  type SearchInlineHandle,
  type SearchTarget,
} from "./SearchInline";

type Props = {
  tabs: Tab[];
  activeId: number;
  onSelect: (id: number) => void;
  onNew: () => void;
  onNewPrivate: () => void;
  onNewPreview: () => void;
  onNewEditor: () => void;
  onNewGitGraph: () => void;
  onClose: (id: number) => void;
  /** Promote a preview (transient) tab to persistent. */
  onPin: (id: number) => void;
  /** Set a terminal tab's custom label; empty string resets to default. */
  onRename: (id: number, title: string) => void;
  /** Move a dragged tab to a new position (insertion gap index). */
  onReorder: (fromId: number, toGapIndex: number) => void;
  onOverrideLanguage?: (id: number, lang: string | null) => void;
  onToggleSidebar: () => void;
  onOpenCommandPalette: () => void;
  onOpenSettings: () => void;
  onNewAntigravity?: () => void;
  onCompile?: () => void;
  onRun?: () => void;
  hasProjectOpen?: boolean;
  isSkillSpace?: boolean;
  isDefaultSkill?: boolean;
  spaceSwitcher: ReactNode;
  searchTarget: SearchTarget;
  searchRef: RefObject<SearchInlineHandle | null>;
  onDockToSidePanel?: (id: number) => void;
  onDragDockHover?: (isHovering: boolean) => void;
  onToggleAntigravitySidePanel?: () => void;
  isAntigravitySidePanelOpen?: boolean;
};

const COMPACT_WIDTH = 720;

export function Header({
  tabs,
  activeId,
  onSelect,
  onNew,
  onNewPrivate,
  onNewPreview,
  onNewEditor,
  onNewGitGraph,
  onClose,
  onPin,
  onRename,
  onReorder,
  onOverrideLanguage,
  onToggleSidebar,
  onOpenCommandPalette,
  onOpenSettings,
  onNewAntigravity,
  onCompile,
  onRun,
  hasProjectOpen = false,
  isSkillSpace = false,
  isDefaultSkill = false,
  spaceSwitcher,
  searchTarget,
  searchRef,
  onDockToSidePanel,
  onDragDockHover,
  onToggleAntigravitySidePanel,
  isAntigravitySidePanelOpen,
}: Props) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      setCompact(w < COMPACT_WIDTH);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const settingsButton = (
    <Button
      variant="ghost"
      size="icon"
      className="size-7 shrink-0 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
      onClick={onOpenSettings}
      title={t("header.settingsTitle")}
    >
      <HugeiconsIcon icon={Settings01Icon} size={15} strokeWidth={1.75} />
    </Button>
  );

  return (
    <div
      ref={rootRef}
      data-tauri-drag-region
      className={`taucode-chrome flex h-10 shrink-0 items-center gap-2 border-b border-border/60 bg-card select-none ${
        IS_MAC ? "pr-2 pl-20" : "pr-0 pl-2"
      }`}
    >
      <div className="flex shrink-0 items-center gap-0.5">
        <Button
          onClick={onToggleSidebar}
          title={t("header.toggleSidebarTitle")}
          variant="ghost"
          size="icon-sm"
          className="shrink-0 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <HugeiconsIcon icon={SidebarLeftIcon} size={18} strokeWidth={1.75} />
        </Button>

        <Button
          size="icon-sm"
          variant="ghost"
          onClick={onOpenCommandPalette}
          title={t("header.commandPaletteTitle")}
          className="shrink-0 gap-1.5 rounded-md px-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <HugeiconsIcon icon={CommandIcon} size={14} strokeWidth={1.75} />
        </Button>
      </div>

      {!IS_MAC && <span className="mx-1 h-full w-px shrink-0 bg-border/70" />}

      {IS_MAC && <span className="mr-1 h-full w-px shrink-0 bg-border/70" />}

      <div
        className="flex min-w-0 flex-1 items-center gap-2"
        data-tauri-drag-region
      >
        {spaceSwitcher}
        <TabBar
          tabs={tabs}
          activeId={activeId}
          onSelect={onSelect}
          onNew={onNew}
          onNewPrivate={onNewPrivate}
          onNewPreview={onNewPreview}
          onNewEditor={onNewEditor}
          onNewGitGraph={onNewGitGraph}
          onNewAntigravity={onNewAntigravity}
          onClose={onClose}
          onPin={onPin}
          onRename={onRename}
          onReorder={onReorder}
          onOverrideLanguage={onOverrideLanguage}
          compact={compact}
          onDockToSidePanel={onDockToSidePanel}
          onDragDockHover={onDragDockHover}
        />
        <div data-tauri-drag-region className="h-full min-w-2 flex-1" />
      </div>

      {onCompile && onRun && (
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={onCompile}
            disabled={!hasProjectOpen || isDefaultSkill}
            className="h-7 w-7 xl:w-auto px-0 xl:px-2 gap-1.5 rounded-md text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
            title={
              isDefaultSkill
                ? t("header.defaultSkillTitle")
                : isSkillSpace
                  ? t("header.compileSkillTitle")
                  : hasProjectOpen
                    ? t("header.compileTitle")
                    : t("header.compileOpenProject")
            }
            aria-label={isSkillSpace ? t("header.compileSkill") : t("header.compile")}
          >
            <HugeiconsIcon icon={HammerIcon} size={14} strokeWidth={1.75} />
            <span className="hidden xl:inline">
              {isDefaultSkill
                ? t("header.defaultSkill")
                : isSkillSpace
                  ? t("header.compileSkill")
                  : t("header.compile")}
            </span>
          </Button>

          {!isSkillSpace && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onRun}
              disabled={!hasProjectOpen}
              className="h-7 w-7 xl:w-auto px-0 xl:px-2 gap-1.5 rounded-md text-xs font-medium text-emerald-500 hover:bg-emerald-500/10 hover:text-emerald-400 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
              title={hasProjectOpen ? t("header.runTitle") : t("header.runOpenProject")}
              aria-label={t("header.run")}
            >
              <HugeiconsIcon icon={PlayIcon} size={14} strokeWidth={1.75} />
              <span className="hidden xl:inline">{t("header.run")}</span>
            </Button>
          )}
        </div>
      )}

      <SearchInline ref={searchRef} target={searchTarget} compact={compact} />

      <ExtensionHeaderActions />

      {onToggleAntigravitySidePanel && (
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleAntigravitySidePanel}
          className={cn(
            "size-7 shrink-0 rounded-md transition-colors",
            isAntigravitySidePanelOpen
              ? "bg-accent text-foreground"
              : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
          title={isAntigravitySidePanelOpen ? t("header.antigravityHide") : t("header.antigravityShow")}
          aria-label="Toggle Antigravity Panel"
        >
          <img
            src="/antigravity/antigravity.svg"
            alt="Antigravity"
            className="size-4 object-contain"
          />
        </Button>
      )}

      {settingsButton}

      {USE_CUSTOM_WINDOW_CONTROLS && (
        <>
          <span className="ml-1 h-5 w-px shrink-0 bg-border/60" />
          <WindowControls />
        </>
      )}
    </div>
  );
}

function ExtensionHeaderActions() {
  const extensions = useExtensionsStore((s) => s.extensions);
  const visibleMap = useExtensionOverlayStore((s) => s.visibleMap);
  const toggleOverlay = useExtensionOverlayStore((s) => s.toggleOverlay);
  const { resolvedMode } = useTheme();
  const actions = ExtensionRegistry.getActiveHeaderActions(extensions);

  if (actions.length === 0) return null;

  return (
    <>
      {actions.map(({ extension, action }) => {
        const targetOverlayId =
          action.toggleOverlay ||
          (action.action.startsWith("overlay:")
            ? action.action.slice("overlay:".length)
            : null);

        const overlayDef = targetOverlayId
          ? extension.contributes?.overlays?.find((o) => o.id === targetOverlayId)
          : undefined;
        const defaultVis =
          overlayDef?.defaultVisible ?? overlayDef?.placement === "background";
        const key = targetOverlayId ? `${extension.id}:${targetOverlayId}` : "";
        const isActive = Boolean(
          targetOverlayId &&
            (visibleMap[key] !== undefined ? visibleMap[key] : defaultVis),
        );

        let iconSrc: string | null = null;
        if (action.icon && (action.icon.includes(".") || action.icon.includes("/"))) {
          const clean = action.icon.replace(/^[\\/]/, "");
          iconSrc = convertFileSrc(
            `${extension.dir_path}/${clean}`.replace(/\\/g, "/"),
          )
            .replace(/%2F/gi, "/")
            .replace(/%5C/gi, "/");
        } else {
          const extIcon = getExtensionIconPath(extension, resolvedMode);
          if (extIcon) {
            iconSrc = convertFileSrc(extIcon.replace(/\\/g, "/"))
              .replace(/%2F/gi, "/")
              .replace(/%5C/gi, "/");
          }
        }

        const handleClick = () => {
          if (targetOverlayId) {
            toggleOverlay(extension.id, targetOverlayId, defaultVis);
          } else {
            window.dispatchEvent(
              new CustomEvent("taucode:extension-command", {
                detail: {
                  extensionId: extension.id,
                  commandId: action.id,
                  action: action.action,
                },
              }),
            );
          }
        };

        return (
          <Button
            key={`${extension.id}:${action.id}`}
            variant="ghost"
            size="icon"
            onClick={handleClick}
            className={cn(
              "size-7 shrink-0 rounded-md transition-colors cursor-pointer",
              isActive
                ? "bg-accent text-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
            title={action.tooltip || action.title}
            aria-label={action.title}
          >
            {iconSrc ? (
              <img
                src={iconSrc}
                alt={action.title}
                className="size-4 object-contain"
              />
            ) : (
              <HugeiconsIcon icon={PackageIcon} size={14} strokeWidth={1.75} />
            )}
          </Button>
        );
      })}
    </>
  );
}
