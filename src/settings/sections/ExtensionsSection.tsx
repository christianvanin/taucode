// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import { useState, useEffect, useMemo, useRef } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { useTheme } from "@/modules/theme";
import { getExtensionIconPath } from "@/modules/extensions/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SectionHeader } from "../components/SectionHeader";
import { formatStarCount, useExtensionsStore } from "@/modules/extensions/store";
import { ExtensionCard } from "@/modules/extensions/components/ExtensionCard";
import {
  Add01Icon,
  PackageIcon,
  Search01Icon,
  Folder01Icon,
  SourceCodeIcon,
  ArrowDown01Icon,
  RefreshIcon,
  Download01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { toast } from "sonner";
import { useTranslation } from "@/modules/i18n";

const ALLOWED_REMOTE_ICON_HOSTS = new Set([
  "raw.githubusercontent.com",
  "github.com",
  "avatars.githubusercontent.com",
  "user-images.githubusercontent.com",
  "private-user-images.githubusercontent.com",
]);

function sanitizeRemoteIconUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    if (!ALLOWED_REMOTE_ICON_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function ExtensionsSection() {
  const { t } = useTranslation();
  const { resolvedMode } = useTheme();
  const {
    extensions,
    isLoading,
    error,
    searchQuery,
    filter,
    awesomeExtensions,
    awesomeLoading,
    awesomeError,
    repoStars,
    repoVersions,
    availableUpdates,
    updatingId,
    updateExtension,
    setSearchQuery,
    setFilter,
    loadExtensions,
    fetchAwesomeExtensions,
    initWatcher,
    installZip,
    installGit,
  } = useExtensionsStore();

  const [isEnteringLink, setIsEnteringLink] = useState(false);
  const [gitUrl, setGitUrl] = useState("");
  const [isCloning, setIsCloning] = useState(false);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});
  const linkInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const cleanup = initWatcher();
    return cleanup;
  }, [initWatcher]);

  useEffect(() => {
    if (isEnteringLink) {
      setTimeout(() => {
        linkInputRef.current?.focus();
      }, 50);
    }
  }, [isEnteringLink]);

  const handleDirectImport = async () => {
    try {
      const selected = await openDialog({
        multiple: false,
        directory: false,
        filters: [
          {
            name: "TauCode Extension (*.tauext, *.zip)",
            extensions: ["tauext", "zip"],
          },
        ],
      });
      if (selected && typeof selected === "string") {
        await installZip(selected);
        toast.success(t("settings.extensions.installSuccess"));
      }
    } catch (err) {
      toast.error(t("settings.extensions.installError", { error: String(err) }));
    }
  };

  const handleInstallGit = async () => {
    const trimmed = gitUrl.trim();
    if (!trimmed || isCloning) return;
    setIsCloning(true);
    try {
      await installGit(trimmed);
      toast.success(t("settings.extensions.gitInstallSuccess"));
      setIsEnteringLink(false);
      setGitUrl("");
    } catch (err) {
      toast.error(t("settings.extensions.gitInstallError", { error: String(err) }));
    } finally {
      setIsCloning(false);
    }
  };

  const filteredExtensions = useMemo(() => {
    return extensions.filter((ext) => {
      // 1. Status Filter
      if (filter === "enabled" && !ext.enabled) return false;
      if (filter === "disabled" && ext.enabled) return false;

      // 2. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = (ext.display_name || ext.name).toLowerCase().includes(q);
        const matchesDesc = (ext.description || "").toLowerCase().includes(q);
        const matchesAuthor = (ext.author || "").toLowerCase().includes(q);
        const matchesId = ext.id.toLowerCase().includes(q);
        if (!matchesName && !matchesDesc && !matchesAuthor && !matchesId) {
          return false;
        }
      }

      return true;
    });
  }, [extensions, filter, searchQuery]);

  const filteredAwesome = useMemo(() => {
    if (!searchQuery.trim()) return awesomeExtensions;
    const q = searchQuery.toLowerCase();
    return awesomeExtensions.filter((item) => {
      const inTags = (item.tags ?? []).some((tg) => tg.toLowerCase().includes(q));
      return (
        item.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (item.description || "").toLowerCase().includes(q) ||
        (item.author || "").toLowerCase().includes(q) ||
        inTags
      );
    });
  }, [awesomeExtensions, searchQuery]);

  const installedMap = useMemo(
    () => new Map(extensions.map((e) => [e.id, e])),
    [extensions],
  );

  const handleInstallAwesome = async (id: string, repoUrl: string) => {
    setInstallingId(id);
    try {
      await installGit(repoUrl);
      toast.success(t("settings.extensions.gitInstallSuccess"));
    } catch (err) {
      toast.error(t("settings.extensions.gitInstallError", { error: String(err) }));
    } finally {
      setInstallingId(null);
    }
  };

  const enabledCount = useMemo(() => extensions.filter((e) => e.enabled).length, [extensions]);
  const disabledCount = useMemo(() => extensions.filter((e) => !e.enabled).length, [extensions]);

  return (
    <div className="flex flex-col gap-6 select-none">
      {/* Intestazione Sezione */}
      <div className="flex items-start justify-between gap-4">
        <SectionHeader
          title={t("settings.extensions.title")}
          description={t("settings.extensions.desc")}
        />

        {/* Spazio inserimento link inline oppure pulsante con menu */}
        {isEnteringLink ? (
          <div className="flex items-center gap-1.5 shrink-0 animate-in fade-in duration-200">
            <div className="relative">
              <Input
                ref={linkInputRef}
                value={gitUrl}
                onChange={(e) => setGitUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    void handleInstallGit();
                  } else if (e.key === "Escape") {
                    setIsEnteringLink(false);
                    setGitUrl("");
                  }
                }}
                placeholder={t("settings.extensions.repoPlaceholder")}
                className="h-7 w-80 text-xs bg-card border-border font-mono pr-7 pl-2.5 shadow-xs"
                disabled={isCloning}
              />
              {gitUrl && !isCloning && (
                <button
                  type="button"
                  onClick={() => setGitUrl("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
            <Button
              size="sm"
              onClick={handleInstallGit}
              disabled={isCloning || !gitUrl.trim()}
              className="h-7 px-3 text-xs gap-1.5 cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs"
            >
              {isCloning ? <Spinner className="size-3" /> : null}
              <span>{isCloning ? t("settings.extensions.cloning") : t("settings.extensions.install")}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setIsEnteringLink(false);
                setGitUrl("");
              }}
              disabled={isCloning}
              className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
              title={t("settings.extensions.cancelShortcut")}
            >
              ✕
            </Button>
          </div>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="sm"
                className="h-7 text-xs gap-1.5 shrink-0 bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs cursor-pointer"
              >
                <HugeiconsIcon icon={Add01Icon} size={13} strokeWidth={2} />
                <span>{t("settings.extensions.installExtension")}</span>
                <HugeiconsIcon icon={ArrowDown01Icon} size={11} className="opacity-70" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 bg-card border-border shadow-md">
              <DropdownMenuItem
                onClick={handleDirectImport}
                className="text-xs gap-2 cursor-pointer py-2 focus:bg-accent"
              >
                <HugeiconsIcon icon={Folder01Icon} size={15} className="text-muted-foreground shrink-0" />
                <div className="flex flex-col">
                  <span className="font-medium text-foreground">{t("settings.extensions.importFromFile")}</span>
                  <span className="text-[10px] text-muted-foreground">{t("settings.extensions.openFileExplorer")}</span>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  setIsEnteringLink(true);
                }}
                className="text-xs gap-2 cursor-pointer py-2 focus:bg-accent"
              >
                <HugeiconsIcon icon={SourceCodeIcon} size={15} className="text-muted-foreground shrink-0" />
                <div className="flex flex-col">
                  <span className="font-medium text-foreground">{t("settings.extensions.enterLink")}</span>
                  <span className="text-[10px] text-muted-foreground">{t("settings.extensions.pasteRepoUrl")}</span>
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* Barra di ricerca e filtri */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <HugeiconsIcon
            icon={Search01Icon}
            size={13}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("settings.extensions.searchPlaceholder")}
            className="h-8 text-xs bg-card border-border pl-8"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-0.5 bg-muted rounded-lg border border-border">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              filter === "all"
                ? "bg-card text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("settings.extensions.filterAll", { count: extensions.length })}
          </button>
          <button
            type="button"
            onClick={() => setFilter("enabled")}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              filter === "enabled"
                ? "bg-card text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("settings.extensions.filterEnabled", { count: enabledCount })}
          </button>
          <button
            type="button"
            onClick={() => setFilter("disabled")}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              filter === "disabled"
                ? "bg-card text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t("settings.extensions.filterDisabled", { count: disabledCount })}
          </button>
          <button
            type="button"
            onClick={() => {
              setFilter("awesome");
              if (awesomeExtensions.length === 0 && !awesomeLoading) {
                void fetchAwesomeExtensions(true);
              }
            }}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              filter === "awesome"
                ? "bg-card text-foreground shadow-xs font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Awesome ({awesomeExtensions.length})
          </button>
        </div>
      </div>

      {/* Awesome Registry View */}
      {filter === "awesome" ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">
              {t("settings.extensions.awesomeAvailableCount", { count: awesomeExtensions.length })}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchAwesomeExtensions(true)}
              disabled={awesomeLoading}
              className="h-7 px-2.5 text-xs gap-1.5 cursor-pointer"
            >
              <HugeiconsIcon icon={RefreshIcon} size={13} className={awesomeLoading ? "animate-spin" : ""} />
              <span>{t("settings.extensions.awesomeRefresh")}</span>
            </Button>
          </div>

          {awesomeError && (
            <div className="p-3 rounded-lg border border-destructive/20 bg-destructive/10 text-destructive text-xs flex items-center justify-between gap-3">
              <span className="break-all">{awesomeError}</span>
              <Button variant="ghost" size="sm" onClick={() => void fetchAwesomeExtensions(true)} className="h-6 text-xs shrink-0">
                {t("settings.extensions.retry")}
              </Button>
            </div>
          )}

          {awesomeLoading && awesomeExtensions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 gap-3 text-muted-foreground">
              <Spinner className="size-6" />
              <span className="text-xs">{t("settings.extensions.awesomeLoading")}</span>
            </div>
          ) : filteredAwesome.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 rounded-lg border border-border bg-card text-center p-6">
              <p className="text-xs text-muted-foreground">
                {t("settings.extensions.awesomeEmpty")}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredAwesome.map((item) => {
                const installedExt = installedMap.get(item.id);
                const isInstalled = Boolean(installedExt);
                const updateInfo = availableUpdates[item.id];
                const isInstallingThis = installingId === item.id || updatingId === item.id;
                const stars = repoStars[item.repoUrl];
                const repoVersion = repoVersions[item.repoUrl];
                const localIcon = installedExt ? getExtensionIconPath(installedExt, resolvedMode) : null;
                const remoteIcon = sanitizeRemoteIconUrl(
                  resolvedMode === "light"
                    ? item.iconLight || item.icon || item.iconDark
                    : item.iconDark || item.icon || item.iconLight,
                );
                const iconSrc = localIcon
                  ? convertFileSrc(localIcon.replace(/\\/g, "/"))
                  : remoteIcon || null;
                const showIcon = Boolean(iconSrc) && !failedIcons[item.id];
                return (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card px-3.5 py-3 shadow-xs hover:border-foreground/20 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`flex size-10 shrink-0 items-center justify-center rounded-lg overflow-hidden ${
                          showIcon ? "bg-transparent" : "border border-border bg-muted"
                        }`}
                      >
                        {showIcon && iconSrc ? (
                          <img
                            src={iconSrc}
                            alt={item.name}
                            onError={() =>
                              setFailedIcons((prev) => ({ ...prev, [item.id]: true }))
                            }
                            className="size-full object-contain p-0.5"
                          />
                        ) : (
                          <HugeiconsIcon icon={PackageIcon} size={20} className="text-primary" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-semibold text-foreground truncate">{item.name}</span>
                          {repoVersion && (
                            <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                              v{repoVersion}
                            </span>
                          )}
                          {stars !== undefined && (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-mono text-muted-foreground shrink-0"
                              title="GitHub Stars"
                            >
                              <svg viewBox="0 0 16 16" fill="currentColor" className="size-3 shrink-0 text-amber-400" aria-hidden="true">
                                <path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z" />
                              </svg>
                              <span>{formatStarCount(stars)}</span>
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">{item.description}</p>
                        )}
                        <div className="flex items-center gap-2 flex-wrap pt-0.5 text-[11px] text-muted-foreground/80">
                          {item.author && <span className="truncate">by {item.author}</span>}
                          {item.tags && item.tags.length > 0 && (
                            <div className="flex items-center gap-1">
                              {item.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-muted/70 text-muted-foreground"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="shrink-0 pt-0.5">
                      {isInstalled && updateInfo ? (
                        <Button
                          size="sm"
                          onClick={() => void updateExtension(item.id)}
                          disabled={installingId !== null || updatingId !== null}
                          className="h-7 px-3 text-xs gap-1.5 cursor-pointer"
                        >
                          {isInstallingThis ? (
                            <Spinner className="size-3" />
                          ) : (
                            <HugeiconsIcon icon={Download01Icon} size={13} />
                          )}
                          <span>
                            {isInstallingThis
                              ? t("settings.extensions.awesomeUpdating")
                              : t("settings.extensions.awesomeUpdateTo", { version: updateInfo.latestVersion })}
                          </span>
                        </Button>
                      ) : isInstalled ? (
                        <span className="inline-flex items-center h-7 px-2.5 rounded-md text-xs font-medium bg-muted text-foreground border border-border">
                          {t("settings.extensions.awesomeInstalledBadge")}
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => void handleInstallAwesome(item.id, item.repoUrl)}
                          disabled={installingId !== null}
                          className="h-7 px-3 text-xs gap-1.5 cursor-pointer"
                        >
                          {isInstallingThis ? (
                            <Spinner className="size-3" />
                          ) : (
                            <HugeiconsIcon icon={Download01Icon} size={13} />
                          )}
                          <span>
                            {isInstallingThis
                              ? t("settings.extensions.awesomeInstalling")
                              : t("settings.extensions.awesomeInstall")}
                          </span>
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>

      {/* Error Banner */}
      {error && (
        <div className="p-3 rounded-lg border border-destructive/20 bg-destructive/10 text-destructive text-xs flex items-center justify-between">
          <span>{error}</span>
          <Button variant="ghost" size="sm" onClick={loadExtensions} className="h-6 text-xs">
            {t("settings.extensions.retry")}
          </Button>
        </div>
      )}

      {/* Extension List / Empty State */}
      {isLoading && extensions.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground">
          <Spinner className="size-6" />
          <span className="text-xs">{t("settings.extensions.loading")}</span>
        </div>
      ) : filteredExtensions.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 rounded-lg border border-border bg-card text-center p-6 shadow-xs">
          <div className="size-10 rounded-full bg-muted flex items-center justify-center text-muted-foreground mb-3">
            <HugeiconsIcon icon={PackageIcon} size={20} />
          </div>
          <h3 className="text-sm font-semibold text-foreground">
            {searchQuery ? t("settings.extensions.noMatchTitle") : t("settings.extensions.emptyTitle")}
          </h3>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm">
            {searchQuery
              ? t("settings.extensions.noMatchDesc")
              : t("settings.extensions.emptyDesc")}
          </p>
          {!searchQuery && (
            <div className="mt-4">
              {isEnteringLink ? (
                <div className="flex items-center gap-1.5 justify-center">
                  <Input
                    value={gitUrl}
                    onChange={(e) => setGitUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        void handleInstallGit();
                      } else if (e.key === "Escape") {
                        setIsEnteringLink(false);
                        setGitUrl("");
                      }
                    }}
                    placeholder={t("settings.extensions.emptyRepoPlaceholder")}
                    className="h-7 w-72 text-xs bg-background border-border font-mono pl-2.5"
                    disabled={isCloning}
                    autoFocus
                  />
                  <Button
                    size="sm"
                    onClick={handleInstallGit}
                    disabled={isCloning || !gitUrl.trim()}
                    className="h-7 px-3 text-xs gap-1.5 cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    {isCloning ? <Spinner className="size-3" /> : null}
                    <span>{isCloning ? t("settings.extensions.cloning") : t("settings.extensions.install")}</span>
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setIsEnteringLink(false);
                      setGitUrl("");
                    }}
                    disabled={isCloning}
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    ✕
                  </Button>
                </div>
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="sm"
                      className="h-7 text-xs gap-1.5 cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs"
                    >
                      <HugeiconsIcon icon={Add01Icon} size={13} strokeWidth={2} />
                      <span>{t("settings.extensions.installExtension")}</span>
                      <HugeiconsIcon icon={ArrowDown01Icon} size={11} className="opacity-70" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="center" className="w-56 bg-card border-border shadow-md">
                    <DropdownMenuItem
                      onClick={handleDirectImport}
                      className="text-xs gap-2 cursor-pointer py-2 focus:bg-accent"
                    >
                      <HugeiconsIcon icon={Folder01Icon} size={15} className="text-muted-foreground shrink-0" />
                      <div className="flex flex-col text-left">
                        <span className="font-medium text-foreground">{t("settings.extensions.importFromFile")}</span>
                        <span className="text-[10px] text-muted-foreground">{t("settings.extensions.openFileExplorer")}</span>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => {
                        setIsEnteringLink(true);
                      }}
                      className="text-xs gap-2 cursor-pointer py-2 focus:bg-accent"
                    >
                      <HugeiconsIcon icon={SourceCodeIcon} size={15} className="text-muted-foreground shrink-0" />
                      <div className="flex flex-col text-left">
                        <span className="font-medium text-foreground">{t("settings.extensions.enterLink")}</span>
                        <span className="text-[10px] text-muted-foreground">{t("settings.extensions.pasteRepoUrl")}</span>
                      </div>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
      {filteredExtensions.map((ext) => (
            <ExtensionCard key={ext.id} extension={ext} />
          ))}
        </div>
      )}
        </>
      )}
    </div>
  );
}
