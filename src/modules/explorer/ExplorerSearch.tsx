// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useTranslation } from "@/modules/i18n";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Cancel01Icon,
  FileSearchIcon,
  Folder01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { invoke } from "@tauri-apps/api/core";
import { currentWorkspaceEnv } from "@/modules/workspace";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { usePreferencesStore } from "@/modules/settings/preferences";
import { fileIconUrl } from "./lib/iconResolver";
import { copyToClipboard, revealInFinder } from "./lib/contextActions";
import { COMPACT_CONTENT, COMPACT_ITEM } from "./lib/menuItemClass";
import { cn } from "@/lib/utils";

type SearchHit = {
  path: string;
  rel: string;
  name: string;
  is_dir: boolean;
};

type SearchResult = {
  hits: SearchHit[];
  truncated: boolean;
};

type GrepHit = {
  path: string;
  rel: string;
  line: number;
  text: string;
};

type GrepResponse = {
  hits: GrepHit[];
  truncated: boolean;
  files_scanned: number;
};

const MIN_QUERY_LEN = 2;
const DEBOUNCE_MS = 250;

type Props = {
  rootPath: string;
  mode?: "files" | "content";
  onOpenFile: (path: string, pin?: boolean, line?: number) => void;
  open: boolean;
  onRequestClose: () => void;
  onActiveChange?: (active: boolean) => void;
  onRevealInTerminal?: (path: string) => void;
};

export type ExplorerSearchHandle = {
  focus: () => void;
  isFocused: () => boolean;
};

export const ExplorerSearch = forwardRef<ExplorerSearchHandle, Props>(
  function ExplorerSearch(
    {
      rootPath,
      mode = "files",
      onOpenFile,
      open,
      onRequestClose,
      onActiveChange,
      onRevealInTerminal,
    }: Props,
    ref,
  ) {
    const { t } = useTranslation();
    const showHidden = usePreferencesStore((s) => s.showHidden);
    const [query, setQuery] = useState("");
    const [fileHits, setFileHits] = useState<SearchHit[]>([]);
    const [contentHits, setContentHits] = useState<GrepHit[]>([]);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [searching, setSearching] = useState(false);
    const [truncated, setTruncated] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const lastKeyboardNavAt = useRef(0);

    const active = query.trim().length > 0;
    const totalHitsCount = mode === "content" ? contentHits.length : fileHits.length;

    useEffect(() => {
      onActiveChange?.(active);
    }, [active, onActiveChange]);

    useEffect(() => {
      if (open) {
        inputRef.current?.focus();
      } else {
        setQuery("");
        setFileHits([]);
        setContentHits([]);
        setSelectedIndex(0);
        setSearching(false);
        setTruncated(false);
      }
    }, [open, mode]);

    useEffect(() => {
      const q = query.trim();
      if (q.length < MIN_QUERY_LEN) {
        setFileHits([]);
        setContentHits([]);
        setSelectedIndex(0);
        setSearching(false);
        setTruncated(false);
        return;
      }
      setSearching(true);
      let alive = true;
      const handle = setTimeout(async () => {
        try {
          if (mode === "content") {
            const res = await invoke<GrepResponse>("fs_grep_interactive", {
              pattern: q,
              root: rootPath,
              maxResults: 150,
              workspace: currentWorkspaceEnv(),
            });
            if (alive) {
              setContentHits(res.hits);
              setTruncated(res.truncated);
              setSelectedIndex(0);
            }
          } else {
            const res = await invoke<SearchResult>("fs_search", {
              root: rootPath,
              query: q,
              limit: 200,
              showHidden,
              workspace: currentWorkspaceEnv(),
            });
            if (alive) {
              setFileHits(res.hits);
              setTruncated(res.truncated);
              setSelectedIndex(0);
            }
          }
        } catch (e) {
          if (alive) {
            console.error("search failed:", e);
            setFileHits([]);
            setContentHits([]);
            setTruncated(false);
            setSelectedIndex(0);
          }
        } finally {
          if (alive) setSearching(false);
        }
      }, DEBOUNCE_MS);

      return () => {
        alive = false;
        clearTimeout(handle);
      };
    }, [query, rootPath, showHidden, mode]);

    useImperativeHandle(
      ref,
      () => ({
        focus: () => {
          requestAnimationFrame(() => {
            inputRef.current?.focus();
          });
        },
        isFocused: () => document.activeElement === inputRef.current,
      }),
      [],
    );

    useEffect(() => {
      if (active && totalHitsCount > 0) {
        const el = scrollRef.current?.querySelector(
          `[data-index="${selectedIndex}"]`,
        );
        el?.scrollIntoView({ block: "nearest" });
      }
    }, [selectedIndex, totalHitsCount, active]);

    const handleSelectFile = (hit: SearchHit) => {
      if (!hit.is_dir) {
        onOpenFile(hit.path, true);
      }
    };

    const handleSelectContent = (hit: GrepHit) => {
      onOpenFile(hit.path, true, hit.line);
    };

    return (
      <div className={cn("flex flex-col", active && "min-h-0 flex-1")}>
        {open ? (
          <div className="relative shrink-0 px-2 py-1.5 animate-in fade-in-0 slide-in-from-top-3 duration-200 ease-out">
            <HugeiconsIcon
              icon={mode === "content" ? FileSearchIcon : Search01Icon}
              size={13}
              strokeWidth={2}
              className="absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  onRequestClose();
                  return;
                }
                if (totalHitsCount > 0) {
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    lastKeyboardNavAt.current = Date.now();
                    setSelectedIndex((prev) => (prev + 1) % totalHitsCount);
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    lastKeyboardNavAt.current = Date.now();
                    setSelectedIndex(
                      (prev) => (prev - 1 + totalHitsCount) % totalHitsCount,
                    );
                  } else if (e.key === "Enter") {
                    e.preventDefault();
                    if (mode === "content") {
                      if (contentHits[selectedIndex]) {
                        handleSelectContent(contentHits[selectedIndex]);
                      }
                    } else {
                      if (fileHits[selectedIndex]) {
                        handleSelectFile(fileHits[selectedIndex]);
                      }
                    }
                  }
                }
              }}
              placeholder={
                mode === "content"
                  ? t("explorer.searchContentPlaceholder")
                  : t("explorer.searchFilesPlaceholder")
              }
              className="h-7 pr-7 pl-6.5 text-xs"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-3.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                aria-label={t("explorer.clearSearch")}
              >
                <HugeiconsIcon icon={Cancel01Icon} size={11} strokeWidth={2} />
              </button>
            ) : null}
          </div>
        ) : null}

        {active ? (
          <ScrollArea className="min-h-0 flex-1">
            <div className="py-1" ref={scrollRef}>
              {searching && totalHitsCount === 0 ? (
                <div className="px-3 py-2 text-[11px] text-muted-foreground">
                  {t("explorer.searching")}
                </div>
              ) : totalHitsCount === 0 ? (
                <div className="px-3 py-2 text-[11px] text-muted-foreground">
                  {t("explorer.noMatches")}
                </div>
              ) : mode === "content" ? (
                contentHits.map((hit, index) => {
                  const fileName = hit.path.split(/[\\/]/).pop() ?? hit.path;
                  const iconUrl = fileIconUrl(fileName);
                  const isSelected = index === selectedIndex;
                  return (
                    <ContextMenu key={`${hit.path}:${hit.line}:${index}`}>
                      <ContextMenuTrigger asChild>
                        <button
                          type="button"
                          data-index={index}
                          onClick={() => handleSelectContent(hit)}
                          onMouseEnter={() => {
                            if (Date.now() - lastKeyboardNavAt.current > 250) {
                              setSelectedIndex(index);
                            }
                          }}
                          className={cn(
                            "flex w-full flex-col gap-0.5 px-2.5 py-1.5 text-left text-xs transition-colors border-b border-border/20 last:border-0",
                            isSelected
                              ? "bg-accent text-foreground"
                              : "hover:bg-accent/50 text-foreground/80",
                          )}
                          title={`${hit.path}:${hit.line}`}
                        >
                          <div className="flex items-center gap-1.5 w-full min-w-0">
                            <img
                              src={iconUrl}
                              alt=""
                              className="size-3.5 shrink-0"
                            />
                            <span className="font-medium truncate text-[11.5px]">
                              {fileName}
                            </span>
                            <span className="text-[10px] text-muted-foreground font-mono">
                              :{hit.line}
                            </span>
                            <span className="ml-auto truncate text-[10px] text-muted-foreground/70 max-w-[40%]">
                              {hit.rel}
                            </span>
                          </div>
                          <div className="truncate font-mono text-[11px] text-muted-foreground/90 pl-5">
                            {hit.text}
                          </div>
                        </button>
                      </ContextMenuTrigger>
                      <ContextMenuContent className={COMPACT_CONTENT}>
                        <ContextMenuItem
                          className={COMPACT_ITEM}
                          onSelect={() => handleSelectContent(hit)}
                        >
                          {t("explorer.openAtLine", { line: hit.line })}
                        </ContextMenuItem>
                        <ContextMenuItem
                          className={COMPACT_ITEM}
                          onSelect={() => void revealInFinder(hit.path)}
                        >
                          {t("explorer.revealInExplorer")}
                        </ContextMenuItem>
                        <ContextMenuSeparator />
                        <ContextMenuItem
                          className={COMPACT_ITEM}
                          onSelect={() => void copyToClipboard(hit.path)}
                        >
                          {t("explorer.copyPath")}
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                  );
                })
              ) : (
                fileHits.map((hit, index) => {
                  const url = hit.is_dir ? null : fileIconUrl(hit.name);
                  const isSelected = index === selectedIndex;
                  return (
                    <ContextMenu key={hit.path}>
                      <ContextMenuTrigger asChild>
                        <button
                          type="button"
                          data-index={index}
                          onClick={() => handleSelectFile(hit)}
                          onMouseEnter={() => {
                            if (Date.now() - lastKeyboardNavAt.current > 250) {
                              setSelectedIndex(index);
                            }
                          }}
                          className={cn(
                            "flex w-full items-center gap-1.5 px-2 py-1 text-left text-xs transition-colors",
                            isSelected
                              ? "bg-accent text-foreground"
                              : "hover:bg-accent/50 text-foreground/80",
                          )}
                          title={hit.path}
                        >
                          {url ? (
                            <img
                              src={url}
                              alt=""
                              className="size-3.5 shrink-0"
                            />
                          ) : (
                            <HugeiconsIcon
                              icon={Folder01Icon}
                              size={13}
                              strokeWidth={1.75}
                              className="shrink-0 text-muted-foreground"
                            />
                          )}
                          <span className="truncate">{hit.name}</span>
                          <span className="ml-auto truncate text-[10px] text-muted-foreground">
                            {hit.rel}
                          </span>
                        </button>
                      </ContextMenuTrigger>
                      <ContextMenuContent className={COMPACT_CONTENT}>
                        {!hit.is_dir && (
                          <ContextMenuItem
                            className={COMPACT_ITEM}
                            onSelect={() => onOpenFile(hit.path, true)}
                          >
                            {t("common.open")}
                          </ContextMenuItem>
                        )}
                        {hit.is_dir && onRevealInTerminal && (
                          <ContextMenuItem
                            className={COMPACT_ITEM}
                            onSelect={() => onRevealInTerminal(hit.path)}
                          >
                            {t("explorer.openInTerminal")}
                          </ContextMenuItem>
                        )}
                        <ContextMenuItem
                          className={COMPACT_ITEM}
                          onSelect={() => void revealInFinder(hit.path)}
                        >
                          {t("explorer.revealInExplorer")}
                        </ContextMenuItem>
                        <ContextMenuSeparator />
                        <ContextMenuItem
                          className={COMPACT_ITEM}
                          onSelect={() => void copyToClipboard(hit.path)}
                        >
                          {t("explorer.copyPath")}
                        </ContextMenuItem>
                      </ContextMenuContent>
                    </ContextMenu>
                  );
                })
              )}
              {truncated && totalHitsCount > 0 ? (
                <div className="px-3 py-1.5 text-[10px] text-muted-foreground">
                  {t("explorer.partialResults")}
                </div>
              ) : null}
            </div>
          </ScrollArea>
        ) : null}
      </div>
    );
  },
);
