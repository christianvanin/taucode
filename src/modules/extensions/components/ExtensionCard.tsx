// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import { useState } from "react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useTheme } from "@/modules/theme";
import type { ExtensionInfo } from "../types";
import { getExtensionIconPath } from "../types";
import { useExtensionsStore } from "../store";
import { Delete02Icon, PackageIcon, Settings01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useTranslation } from "@/modules/i18n";

interface Props {
  extension: ExtensionInfo;
}

export function ExtensionCard({ extension }: Props) {
  const { t } = useTranslation();
  const toggleExtension = useExtensionsStore((s) => s.toggleExtension);
  const uninstallExtension = useExtensionsStore((s) => s.uninstallExtension);

  const [toggling, setToggling] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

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

  const title = extension.display_name || extension.name;
  const { resolvedMode } = useTheme();
  const iconPath = getExtensionIconPath(extension, resolvedMode);
  const settingsTab =
    extension.contributes?.tabs?.find((tab) => tab.id === "settings") ??
    extension.contributes?.tabs?.[0] ??
    null;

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

  return (
    <div
      className={`flex items-start justify-between gap-4 rounded-lg border px-3.5 py-3 transition-colors shadow-xs hover:border-foreground/20 ${
        extension.enabled
          ? "border-border bg-card"
          : "border-border bg-muted/50 opacity-80"
      }`}
    >
      {/* Left: Icon & Info */}
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <div
          className={`flex size-10 shrink-0 items-center justify-center rounded-lg overflow-hidden ${
            iconPath ? "bg-transparent" : "border border-border bg-muted"
          }`}
        >
          {iconPath ? (
            <img
              src={convertFileSrc(iconPath)}
              alt={title}
              className="size-full object-contain p-0.5"
            />
          ) : (
            <HugeiconsIcon icon={PackageIcon} size={20} className="text-primary" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-foreground">
              {title}
            </span>
            <span className="text-[10px] font-mono text-muted-foreground shrink-0 bg-muted px-1.5 py-0.5 rounded border border-border/50">
              v{extension.version}
            </span>
            {extension.author && (
              <span className="text-[11px] text-muted-foreground">
                {t("settings.extensions.byAuthor", { author: extension.author })}
              </span>
            )}
          </div>

          <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
            {extension.description || t("settings.extensions.noDescription")}
          </p>
        </div>
      </div>

      {/* Right: Actions (Settings + Switch + Delete) */}
      <div className="flex items-center gap-2 shrink-0 pt-0.5">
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
