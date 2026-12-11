// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import { useState, useEffect, useMemo, useRef } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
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
  StarIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { toast } from "sonner";
import { useTranslation } from "@/modules/i18n";

export function ExtensionsSection() {
  const { t, language } = useTranslation();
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
  const linkInputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const TOAST_ID = "taucode-reddit-extensions-popup";
    const short = (language || "en").toLowerCase().split("-")[0];
    const copyMap: Record<string, { title: string; body: string; cta: string }> = {
      it: {
        title: "Community r/taucode",
        body: "Visita il subreddit r/taucode per scoprire novità, estensioni della community e pubblicare le tue estensioni!",
        cta: "Visita r/taucode",
      },
      fr: {
        title: "Communauté r/taucode",
        body: "Visitez le subreddit r/taucode pour voir les nouveautés, les extensions de la communauté et publier vos propres extensions !",
        cta: "Visiter r/taucode",
      },
      de: {
        title: "r/taucode Community",
        body: "Besuche das Subreddit r/taucode für Neuigkeiten, Community-Erweiterungen und um eigene Erweiterungen zu veröffentlichen!",
        cta: "r/taucode besuchen",
      },
      es: {
        title: "Comunidad r/taucode",
        body: "¡Visita el subreddit r/taucode para ver novedades, extensiones de la comunidad y publicar tus propias extensiones!",
        cta: "Visitar r/taucode",
      },
      en: {
        title: "r/taucode Community",
        body: "Visit the r/taucode subreddit to check out news, community extensions, and publish your own extensions!",
        cta: "Visit r/taucode",
      },
    };
    const copy = copyMap[short] || copyMap.en;

    const showToast = () => {
      toast.info(copy.title, {
        id: TOAST_ID,
        position: "bottom-center",
        description: copy.body,
        icon: (
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 216 216" className="size-5 shrink-0" aria-hidden="true">
            <defs>
              <radialGradient id="snoo-rg-1" cx="169.75" cy="92.19" r="50.98" fx="169.75" fy="92.19" gradientTransform="matrix(1 0 0 .87 0 11.64)" gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#feffff" />
                <stop offset=".4" stopColor="#feffff" />
                <stop offset=".51" stopColor="#f9fcfc" />
                <stop offset=".62" stopColor="#edf3f5" />
                <stop offset=".7" stopColor="#dee9ec" />
                <stop offset=".72" stopColor="#d8e4e8" />
                <stop offset=".76" stopColor="#ccd8df" />
                <stop offset=".8" stopColor="#c8d5dd" />
                <stop offset=".83" stopColor="#ccd6de" />
                <stop offset=".85" stopColor="#d8dbe2" />
                <stop offset=".88" stopColor="#ede3e9" />
                <stop offset=".9" stopColor="#ffebef" />
              </radialGradient>
              <radialGradient id="snoo-rg-2" cx="47.31" cy="92.19" r="50.98" fx="47.31" fy="92.19" gradientTransform="matrix(1 0 0 .87 0 11.64)" gradientUnits="userSpaceOnUse" href="#snoo-rg-1" />
              <radialGradient id="snoo-rg-3" cx="109.61" cy="85.59" r="153.78" fx="109.61" fy="85.59" gradientTransform="matrix(1 0 0 .7 0 25.56)" gradientUnits="userSpaceOnUse" href="#snoo-rg-1" />
              <radialGradient id="snoo-rg-4" cx="-6.01" cy="64.68" r="12.85" fx="-6.01" fy="64.68" gradientTransform="matrix(1.07 0 0 1.55 81.08 27.26)" gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#f60" />
                <stop offset=".5" stopColor="#ff4500" />
                <stop offset=".7" stopColor="#fc4301" />
                <stop offset=".82" stopColor="#f43f07" />
                <stop offset=".92" stopColor="#e53812" />
                <stop offset="1" stopColor="#d4301f" />
              </radialGradient>
              <radialGradient id="snoo-rg-5" cx="-73.55" cy="64.68" r="12.85" fx="-73.55" fy="64.68" gradientTransform="matrix(-1.07 0 0 1.55 62.87 27.26)" gradientUnits="userSpaceOnUse" href="#snoo-rg-4" />
              <radialGradient id="snoo-rg-6" cx="107.93" cy="166.96" r="45.3" fx="107.93" fy="166.96" gradientTransform="matrix(1 0 0 .66 0 57.4)" gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#172e35" />
                <stop offset=".29" stopColor="#0e1c21" />
                <stop offset=".73" stopColor="#030708" />
                <stop offset="1" />
              </radialGradient>
              <radialGradient id="snoo-rg-7" cx="147.88" cy="32.94" r="39.77" fx="147.88" fy="32.94" gradientTransform="matrix(1 0 0 .98 0 .54)" gradientUnits="userSpaceOnUse" href="#snoo-rg-1" />
              <radialGradient id="snoo-rg-8" cx="131.31" cy="73.08" r="32.6" fx="131.31" fy="73.08" gradientUnits="userSpaceOnUse">
                <stop offset=".48" stopColor="#7a9299" />
                <stop offset=".67" stopColor="#172e35" />
                <stop offset=".75" />
                <stop offset=".82" stopColor="#172e35" />
              </radialGradient>
            </defs>
            <path fill="#ff4500" d="M108 0C48.35 0 0 48.35 0 108c0 29.82 12.09 56.82 31.63 76.37l-20.57 20.57C6.98 209.02 9.87 216 15.64 216H108c59.65 0 108-48.35 108-108S167.65 0 108 0Z" />
            <circle cx="169.22" cy="106.98" r="25.22" fill="url(#snoo-rg-1)" />
            <circle cx="46.78" cy="106.98" r="25.22" fill="url(#snoo-rg-2)" />
            <ellipse cx="108.06" cy="128.64" fill="url(#snoo-rg-3)" rx="72" ry="54" />
            <path fill="url(#snoo-rg-4)" d="M86.78 123.48c-.42 9.08-6.49 12.38-13.56 12.38s-12.46-4.93-12.04-14.01c.42-9.08 6.49-15.02 13.56-15.02s12.46 7.58 12.04 16.66Z" />
            <path fill="url(#snoo-rg-5)" d="M129.35 123.48c.42 9.08 6.49 12.38 13.56 12.38s12.46-4.93 12.04-14.01c-.42-9.08-6.49-15.02-13.56-15.02s-12.46 7.58-12.04 16.66Z" />
            <ellipse cx="79.63" cy="116.37" fill="#ffc49c" rx="2.8" ry="3.05" />
            <ellipse cx="146.21" cy="116.37" fill="#ffc49c" rx="2.8" ry="3.05" />
            <path fill="url(#snoo-rg-6)" d="M108.06 142.92c-8.76 0-17.16.43-24.92 1.22-1.33.13-2.17 1.51-1.65 2.74 4.35 10.39 14.61 17.69 26.57 17.69s22.23-7.3 26.57-17.69c.52-1.23-.33-2.61-1.65-2.74-7.77-.79-16.16-1.22-24.92-1.22Z" />
            <circle cx="147.49" cy="49.43" r="17.87" fill="url(#snoo-rg-7)" />
            <path fill="url(#snoo-rg-8)" d="M107.8 76.92c-2.14 0-3.87-.89-3.87-2.27 0-16.01 13.03-29.04 29.04-29.04 2.14 0 3.87 1.73 3.87 3.87s-1.73 3.87-3.87 3.87c-11.74 0-21.29 9.55-21.29 21.29 0 1.38-1.73 2.27-3.87 2.27Z" />
            <path fill="#842123" d="M62.82 122.65c.39-8.56 6.08-14.16 12.69-14.16 6.26 0 11.1 6.39 11.28 14.33.17-8.88-5.13-15.99-12.05-15.99s-13.14 6.05-13.56 15.2c-.42 9.15 4.97 13.83 12.04 13.83h.52c-6.44-.16-11.3-4.79-10.91-13.2Zm90.48 0c-.39-8.56-6.08-14.16-12.69-14.16-6.26 0-11.1 6.39-11.28 14.33-.17-8.88 5.13-15.99 12.05-15.99 7.07 0 13.14 6.05 13.56 15.2.42 9.15-4.97 13.83-12.04 13.83h-.52c6.44-.16 11.3-4.79 10.91-13.2Z" />
          </svg>
        ),
        action: {
          label: copy.cta,
          onClick: () => void openUrl("https://www.reddit.com/r/taucode/"),
        },
        duration: 12000,
      });
    };

    const isPanelVisible = () => {
      const el = rootRef.current;
      if (!el) return false;
      return el.closest('[aria-hidden="true"]') === null;
    };

    if (isPanelVisible()) {
      showToast();
    } else {
      toast.dismiss(TOAST_ID);
    }

    const tabWrapper = rootRef.current?.closest("[aria-hidden]");
    let observer: MutationObserver | null = null;
    if (tabWrapper) {
      observer = new MutationObserver(() => {
        if (isPanelVisible()) {
          showToast();
        } else {
          toast.dismiss(TOAST_ID);
        }
      });
      observer.observe(tabWrapper, { attributes: true, attributeFilter: ["aria-hidden", "class"] });
    }

    return () => {
      observer?.disconnect();
      toast.dismiss(TOAST_ID);
    };
  }, [language]);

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
    <div ref={rootRef} className="flex flex-col gap-6 select-none">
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
              {awesomeExtensions.length} estensioni disponibili nel registro Awesome
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void fetchAwesomeExtensions(true)}
              disabled={awesomeLoading}
              className="h-7 px-2.5 text-xs gap-1.5 cursor-pointer"
            >
              <HugeiconsIcon icon={RefreshIcon} size={13} className={awesomeLoading ? "animate-spin" : ""} />
              <span>Aggiorna</span>
            </Button>
          </div>

          {awesomeError && (
            <div className="p-3 rounded-lg border border-destructive/20 bg-destructive/10 text-destructive text-xs flex items-center justify-between gap-3">
              <span className="break-all">{awesomeError}</span>
              <Button variant="ghost" size="sm" onClick={() => void fetchAwesomeExtensions(true)} className="h-6 text-xs shrink-0">
                Riprova
              </Button>
            </div>
          )}

          {awesomeLoading && awesomeExtensions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 gap-3 text-muted-foreground">
              <Spinner className="size-6" />
              <span className="text-xs">Scaricamento lista Awesome da GitHub...</span>
            </div>
          ) : filteredAwesome.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 rounded-lg border border-border bg-card text-center p-6">
              <p className="text-xs text-muted-foreground">
                Nessuna estensione trovata nel registro Awesome.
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
                const remoteIcon =
                  resolvedMode === "light"
                    ? item.iconLight || item.icon || item.iconDark
                    : item.iconDark || item.icon || item.iconLight;
                const iconSrc = localIcon ? convertFileSrc(localIcon) : remoteIcon || null;
                return (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card px-3.5 py-3 shadow-xs hover:border-foreground/20 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`flex size-10 shrink-0 items-center justify-center rounded-lg overflow-hidden ${
                          iconSrc ? "bg-transparent" : "border border-border bg-muted"
                        }`}
                      >
                        {iconSrc ? (
                          <img
                            src={iconSrc}
                            alt={item.name}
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
                              <HugeiconsIcon icon={StarIcon} size={12} className="text-amber-400" />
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
                          <span>{isInstallingThis ? "Aggiorno..." : `Aggiorna v${updateInfo.latestVersion}`}</span>
                        </Button>
                      ) : isInstalled ? (
                        <span className="inline-flex items-center h-7 px-2.5 rounded-md text-xs font-medium bg-muted text-foreground border border-border">
                          Installata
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
                          <span>{isInstallingThis ? "Installo..." : "Installa"}</span>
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
