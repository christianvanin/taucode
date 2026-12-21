// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import { useState } from "react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useTheme } from "@/modules/theme";
import type { ExtensionInfo } from "../types";
import { getExtensionIconPath, resolveExtensionText } from "../types";
import { formatStarCount, useExtensionsStore } from "../store";
import { Delete02Icon, PackageIcon, Settings01Icon, Download01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useTranslation } from "@/modules/i18n";

interface Props {
  extension: ExtensionInfo;
}

export function ExtensionCard({ extension }: Props) {
  const { t, language } = useTranslation();
  const toggleExtension = useExtensionsStore((s) => s.toggleExtension);
  const uninstallExtension = useExtensionsStore((s) => s.uninstallExtension);
  const awesomeExtensions = useExtensionsStore((s) => s.awesomeExtensions);
  const repoStars = useExtensionsStore((s) => s.repoStars);
  const availableUpdate = useExtensionsStore((s) => s.availableUpdates[extension.id]);
  const updatingId = useExtensionsStore((s) => s.updatingId);
  const updateExtension = useExtensionsStore((s) => s.updateExtension);

  const awesomeMatch = awesomeExtensions.find((a) => a.id === extension.id);
  const starUrl = awesomeMatch?.repoUrl || extension.homepage || "";
  const stars = starUrl ? repoStars[starUrl] : undefined;

  const [toggling, setToggling] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [iconFailed, setIconFailed] = useState(false);

  const handleToggle = async (enabled: boolean) => {
    setToggling(true);
    try {
      await toggleExtension(extension.id, enabled);
    } catch (err) {
      console.error("[Extensions] Errore toggle estensione:", err);
    } finally {
      setToggling(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await uninstallExtension(extension.id);
    } catch (err) {
      console.error("[Extensions] Errore disinstallazione estensione:", err);
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const title = resolveExtensionText(
    extension.display_name || extension.name,
    extension.display_name_i18n,
    language,
  );
  const description = resolveExtensionText(
    extension.description || t("settings.extensions.noDescription"),
    extension.description_i18n,
    language,
  );
  const { resolvedMode } = useTheme();
  const iconPath = getExtensionIconPath(extension, resolvedMode);
  const tabs = extension.contributes?.tabs ?? [];
  const explicitSettingsTab = tabs.find(
    (tab) => tab.showInSettings === true || (tab.id === "settings" && tab.showInSettings !== false),
  );
  const fallbackSettingsTab = tabs.find((tab) => {
    if (tab.showInSettings === false) return false;
    const exts = tab.fileExtensions ?? (tab as { file_extensions?: string[] }).file_extensions;
    return !(exts && exts.length > 0);
  });
  const settingsTab = explicitSettingsTab ?? fallbackSettingsTab ?? null;

  const handleOpenSettingsTab = () => {
    if (!settingsTab) return;
    window.dispatchEvent(
      new CustomEvent("terax:open-extension-tab", {
        detail: {
          extensionId: extension.id,
          tabContributionId: settingsTab.id,
          title: settingsTab.title || title,
        },
      }),
    );
  };

  const handleOpenDetailsTab = () => {
    window.dispatchEvent(
      new CustomEvent("terax:open-extension-tab", {
        detail: {
          extensionId: extension.id,
          tabContributionId: "__details__",
          title,
        },
      }),
    );
  };

  return (
    <div
      onClick={handleOpenDetailsTab}
      className={`flex items-start justify-between gap-4 rounded-lg border px-3.5 py-3 transition-colors shadow-xs hover:border-foreground/20 cursor-pointer ${
        extension.enabled
          ? "border-border bg-card"
          : "border-border bg-muted/50 opacity-80"
      }`}
    >
      {/* Left: Icon & Info */}
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <div
          className={`flex size-10 shrink-0 items-center justify-center rounded-lg overflow-hidden ${
            iconPath && !iconFailed ? "bg-transparent" : "border border-border bg-muted"
          }`}
        >
          {iconPath && !iconFailed ? (
            <img
              src={convertFileSrc(iconPath.replace(/\\/g, "/"))}
              alt={title}
              onError={() => setIconFailed(true)}
              className="size-full object-contain p-0.5"
            />
          ) : (
            <HugeiconsIcon icon={PackageIcon} size={20} className="text-primary" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-semibold text-foreground truncate">
              {title}
            </span>
            <span className="text-[11px] font-mono text-muted-foreground shrink-0">
              v{extension.version}
            </span>
            {stars !== undefined && (
              <span
                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground font-mono shrink-0"
                title="GitHub Stars"
              >
                <svg viewBox="0 0 16 16" fill="currentColor" className="size-3 shrink-0 text-amber-400" aria-hidden="true">
                  <path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z" />
                </svg>
                <span>{formatStarCount(stars)}</span>
              </span>
            )}
          </div>

          <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
            {description}
          </p>

          {extension.author && (
            <div className="text-[11px] text-muted-foreground/80 truncate pt-0.5">
              {t("settings.extensions.byAuthor", { author: extension.author })}
            </div>
          )}
        </div>
      </div>

      {/* Right: Actions (Settings + Switch + Delete) */}
      <div
        className="flex items-center gap-2 shrink-0 pt-0.5"
        onClick={(e) => e.stopPropagation()}
      >
        {availableUpdate && (
          <Button
            size="sm"
            onClick={() => void updateExtension(extension.id)}
            disabled={updatingId !== null}
            className="h-7 px-2.5 text-xs gap-1.5 cursor-pointer"
            title={`Aggiorna alla v${availableUpdate.latestVersion}`}
          >
            <HugeiconsIcon icon={Download01Icon} size={13} />
            <span>{updatingId === extension.id ? "..." : `v${availableUpdate.latestVersion}`}</span>
          </Button>
        )}

        {extension.enabled && settingsTab && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleOpenSettingsTab}
            className="h-7 px-2 text-xs gap-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
            title={settingsTab.title || t("header.settings")}
          >
            <HugeiconsIcon icon={Settings01Icon} size={13} strokeWidth={1.75} />
            <span>{t("header.settings")}</span>
          </Button>
        )}

        <Switch
          checked={extension.enabled}
          onCheckedChange={handleToggle}
          disabled={toggling || deleting}
          title={
            extension.enabled
              ? t("settings.extensions.disableTooltip")
              : t("settings.extensions.enableTooltip")
          }
        />

        {confirmDelete ? (
          <div className="flex items-center gap-1.5 animate-in fade-in duration-150">
            <span className="text-[11px] text-destructive font-medium">{t("settings.extensions.confirmDelete")}</span>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleDelete}
              disabled={deleting}
              className="h-6 px-2 text-[11px] cursor-pointer"
            >
              {deleting ? "..." : t("settings.extensions.yes")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmDelete(false)}
              disabled={deleting}
              className="h-6 px-2 text-[11px] cursor-pointer"
            >
              {t("settings.extensions.no")}
            </Button>
          </div>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setConfirmDelete(true)}
            disabled={toggling || deleting}
            className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer transition-colors"
            title={t("settings.extensions.uninstallTooltip")}
          >
            <HugeiconsIcon icon={Delete02Icon} size={14} />
          </Button>
        )}
      </div>
    </div>
  );
}
