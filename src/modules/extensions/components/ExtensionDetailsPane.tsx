// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import { useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useTheme } from "@/modules/theme";
import { useTranslation } from "@/modules/i18n";
import { formatStarCount, useExtensionsStore } from "../store";
import { getExtensionIconPath, resolveExtensionText, type ExtensionInfo } from "../types";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon, Tick01Icon, PackageIcon, StarIcon, Download01Icon } from "@hugeicons/core-free-icons";

interface ExtensionDetailsPaneProps {
  extension: ExtensionInfo;
  onClose?: () => void;
  onOpenFile?: (path: string, pin?: boolean, line?: number, customTitle?: string) => void;
}

export function ExtensionDetailsPane({
  extension,
  onOpenFile,
}: ExtensionDetailsPaneProps) {
  const { resolvedMode } = useTheme();
  const { language } = useTranslation();
  const toggleExtension = useExtensionsStore((s) => s.toggleExtension);
  const awesomeExtensions = useExtensionsStore((s) => s.awesomeExtensions);
  const repoStars = useExtensionsStore((s) => s.repoStars);
  const availableUpdate = useExtensionsStore((s) => s.availableUpdates[extension.id]);
  const updatingId = useExtensionsStore((s) => s.updatingId);
  const updateExtension = useExtensionsStore((s) => s.updateExtension);
  const [toggling, setToggling] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);

  const awesomeMatch = awesomeExtensions.find((a) => a.id === extension.id);
  const starUrl = awesomeMatch?.repoUrl || extension.homepage || "";
  const stars = starUrl ? repoStars[starUrl] : undefined;

  const title = resolveExtensionText(
    extension.display_name || extension.name,
    extension.display_name_i18n,
    language,
  );
  const description = resolveExtensionText(
    extension.description || "",
    extension.description_i18n,
    language,
  );
  const iconPath = getExtensionIconPath(extension, resolvedMode);
  const manifestPath = `${extension.dir_path.replace(/[\\/]+$/, "")}/taucode-extension.json`;

  const tabs = extension.contributes?.tabs ?? [];
  const skills = extension.contributes?.skills ?? [];
  const mcpServers = Object.entries(extension.contributes?.mcpServers ?? {});
  const commands = extension.contributes?.commands ?? [];
  const overlays = extension.contributes?.overlays ?? [];

  const handleToggle = async (enabled: boolean) => {
    setToggling(true);
    try {
      await toggleExtension(extension.id, enabled);
    } finally {
      setToggling(false);
    }
  };

  const handleCopyPath = () => {
    navigator.clipboard?.writeText(extension.dir_path).then(() => {
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 1400);
    });
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-background text-foreground">
      <div className="w-full px-8 py-7 space-y-6">
        {/* Flat Header */}
        <header className="flex items-start justify-between gap-6 pb-6 border-b border-border/60">
          <div className="flex items-start gap-4 min-w-0">
            <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden mt-0.5">
              {iconPath ? (
                <img
                  src={convertFileSrc(iconPath)}
                  alt={title}
                  className="size-full object-contain"
                />
              ) : (
                <HugeiconsIcon icon={PackageIcon} size={28} className="text-muted-foreground" />
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <h1 className="text-lg font-semibold tracking-tight text-foreground">
                  {title}
                </h1>
                <span className="text-xs font-mono text-muted-foreground">
                  v{extension.version}
                </span>
                {stars !== undefined && (
                  <span className="inline-flex items-center gap-1 text-xs font-mono text-muted-foreground" title="GitHub Stars">
                    <HugeiconsIcon icon={StarIcon} size={13} className="text-amber-400" />
                    <span>{formatStarCount(stars)}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
                <span className="font-mono">{extension.id}</span>
                {extension.author && (
                  <>
                    <span>&middot;</span>
                    <span>{extension.author}</span>
                  </>
                )}
                {extension.homepage && (
                  <>
                    <span>&middot;</span>
                    <a
                      href={extension.homepage}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary hover:underline truncate max-w-xs"
                    >
                      {extension.homepage}
                    </a>
                  </>
                )}
              </div>

              {description && (
                <p className="text-xs text-muted-foreground leading-relaxed pt-1.5 max-w-3xl">
                  {description}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 pt-1">
            {availableUpdate && (
              <Button
                size="sm"
                onClick={() => void updateExtension(extension.id)}
                disabled={updatingId !== null}
                className="h-7 px-2.5 text-xs gap-1.5 cursor-pointer"
              >
                <HugeiconsIcon icon={Download01Icon} size={13} />
                <span>
                  {updatingId === extension.id
                    ? "Aggiorno..."
                    : `Aggiorna v${availableUpdate.latestVersion}`}
                </span>
              </Button>
            )}
            <Switch
              checked={extension.enabled}
              onCheckedChange={handleToggle}
              disabled={toggling}
            />
          </div>
        </header>

        {/* Key-Value Sections (Full Width, No Cards) */}
        <div className="divide-y divide-border/50 text-xs">
          {/* Posizione */}
          <div className="py-4 grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 md:gap-6 items-center">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Posizione
            </span>
            <div className="flex items-center justify-between gap-4 min-w-0">
              <code className="font-mono text-foreground/85 truncate">
                {extension.dir_path}
              </code>
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleCopyPath}
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground gap-1.5 cursor-pointer"
                >
                  <HugeiconsIcon icon={copiedPath ? Tick01Icon : Copy01Icon} size={13} />
                  <span>{copiedPath ? "Copiato" : "Copia"}</span>
                </Button>
                {onOpenFile && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpenFile(manifestPath, true)}
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Apri manifest
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* File Viewer & Tab */}
          {tabs.length > 0 && (
            <div className="py-4 grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 md:gap-6 items-start">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground pt-1">
                File Viewer &amp; Tab
              </span>
              <div className="space-y-2">
                {tabs.map((tab) => (
                  <div key={tab.id} className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-medium text-foreground">{tab.title}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">{tab.id}</span>
                    </div>
                    {tab.fileExtensions && tab.fileExtensions.length > 0 && (
                      <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                        {tab.fileExtensions
                          .map((ext) => (ext.startsWith(".") ? ext : `.${ext}`))
                          .join(", ")}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* MCP Servers */}
          {mcpServers.length > 0 && (
            <div className="py-4 grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 md:gap-6 items-start">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground pt-1">
                MCP Servers
              </span>
              <div className="space-y-2">
                {mcpServers.map(([srvName, srv]) => (
                  <div key={srvName} className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-4">
                    <span className="font-mono font-medium text-foreground shrink-0">{srvName}</span>
                    <span className="font-mono text-[11px] text-muted-foreground truncate">
                      {srv.command} {(srv.args ?? []).join(" ")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AI Skills */}
          {skills.length > 0 && (
            <div className="py-4 grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 md:gap-6 items-start">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground pt-1">
                AI Skills
              </span>
              <div className="space-y-2">
                {skills.map((sk) => {
                  const skillMd = `${extension.dir_path.replace(/[\\/]+$/, "")}/${sk.path.replace(/^[\\/]+/, "")}/SKILL.md`;
                  return (
                    <div key={sk.name} className="flex items-center justify-between gap-4">
                      <div className="flex items-baseline gap-2.5 min-w-0">
                        <span className="font-mono font-medium text-foreground">{sk.name}</span>
                        <span className="font-mono text-[11px] text-muted-foreground truncate">
                          {sk.path}
                        </span>
                      </div>
                      {onOpenFile && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onOpenFile(skillMd, true)}
                          className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
                        >
                          Apri SKILL.md
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {(commands.length > 0 || overlays.length > 0) && (
            <div className="py-4 grid grid-cols-1 md:grid-cols-[180px_1fr] gap-2 md:gap-6 items-center">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Altro
              </span>
              <div className="flex items-center gap-6 text-muted-foreground">
                {commands.length > 0 && (
                  <span>
                    Comandi: <strong className="text-foreground font-medium">{commands.length}</strong>
                  </span>
                )}
                {overlays.length > 0 && (
                  <span>
                    Overlay: <strong className="text-foreground font-medium">{overlays.length}</strong>
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
