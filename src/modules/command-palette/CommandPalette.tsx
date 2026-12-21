// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import {
  Command,
  CommandGroup,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { fileIconUrl } from "@/modules/explorer/lib/iconResolver";
import { useTranslation, type TranslationKey } from "@/modules/i18n";
import { usePreferencesStore } from "@/modules/settings/preferences";
import {
  getBindingTokens,
  SHORTCUTS,
  type KeyBinding,
  type ShortcutId,
} from "@/modules/shortcuts";
import {
  AlertCircleIcon,
  Cancel01Icon,
  CommandIcon,
  Search01Icon,
  TerminalIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Command as CommandPrimitive } from "cmdk";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { COMMAND_GROUPS } from "./commands";
import { useCommandHistory } from "./hooks/useCommandHistory";
import {
  CONTENT_SEARCH_MIN_QUERY,
  useContentSearch,
} from "./hooks/useContentSearch";
import { fuzzyBest } from "./lib/fuzzy";
import { MODE_HINTS, parseQuery } from "./lib/mode";
import { mruRank, mruSnapshot, recordUse } from "./lib/mru";
import type { PaletteItem } from "./types";

type Props = {
  active: boolean;
  initialMode?: "commands" | "content";
  focusTick?: number;
  commandItems: PaletteItem[];
  workspaceRoot: string | null;
  onOpenContentHit: (path: string, line: number) => void;
  insertCommand: ((cmd: string) => void) | null;
};

const SHORTCUTS_BY_ID = new Map(SHORTCUTS.map((s) => [s.id, s]));

export function CommandPalette({
  active,
  initialMode,
  focusTick,
  commandItems,
  workspaceRoot,
  onOpenContentHit,
  insertCommand,
}: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState(initialMode === "content" ? "#" : "");
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const lastFocusTickRef = useRef(focusTick);
  const userShortcuts = usePreferencesStore((s) => s.shortcuts);

  const parsed = parseQuery(query);

  const content = useContentSearch(
    workspaceRoot,
    parsed.term,
    active && parsed.mode === "content",
  );
  const history = useCommandHistory(
    parsed.term,
    active && parsed.mode === "history",
  );

  const mru = useMemo(
    () => (active ? mruSnapshot() : {}),
    [active, focusTick],
  );

  const rankedCommands = useMemo(() => {
    if (parsed.mode !== "commands") return [];
    return rankCommands(commandItems, parsed.term, mru, (group) =>
      t(`commandPalette.groups.${group}` as TranslationKey),
    );
  }, [commandItems, parsed.term, parsed.mode, mru, t]);

  useEffect(() => {
    if (!active) return;
    if (focusTick !== lastFocusTickRef.current) {
      lastFocusTickRef.current = focusTick;
      setQuery(initialMode === "content" ? "#" : "");
      setValue("");
    }
    const handle = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(handle);
  }, [active, initialMode, focusTick]);

  const runCommand = useCallback((item: PaletteItem) => {
    if (item.disabledReason) return;
    if (item.id === "search.content") {
      setQuery("#");
      inputRef.current?.focus();
      return;
    }
    if (item.id === "history.open") {
      setQuery(">");
      inputRef.current?.focus();
      return;
    }
    recordUse(item.id);
    window.setTimeout(item.run, 0);
  }, []);

  const openContent = useCallback(
    (path: string, line: number) => {
      onOpenContentHit(path, line);
    },
    [onOpenContentHit],
  );

  const runHistory = useCallback(
    (cmd: string) => {
      if (!insertCommand) return;
      insertCommand(cmd);
    },
    [insertCommand],
  );

  const placeholder =
    parsed.mode === "content"
      ? t("commandPalette.placeholderContent")
      : parsed.mode === "history"
        ? t("commandPalette.placeholderHistory")
        : t("commandPalette.placeholder");

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background text-foreground select-none">
      <Command
        shouldFilter={false}
        loop
        value={value}
        onValueChange={setValue}
        className="flex min-h-0 flex-1 flex-col rounded-none bg-transparent p-0 text-foreground"
      >
        <div className="min-h-0 flex-1 overflow-y-auto px-8 pt-6 pb-8 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="mx-auto flex w-full max-w-160 flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h1 className="text-[18px] font-semibold tracking-tight">
                {t("commandPalette.title")}
              </h1>
              <p className="text-[12px] text-muted-foreground">
                {t("commandPalette.desc")}
              </p>
            </div>

            <div className="relative flex items-center">
              <HugeiconsIcon
                icon={Search01Icon}
                size={14}
                strokeWidth={2}
                className="pointer-events-none absolute left-3 text-muted-foreground"
              />
              <CommandPrimitive.Input
                ref={inputRef}
                id="terax-command-palette-input"
                value={query}
                onValueChange={setQuery}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && query) {
                    e.preventDefault();
                    setQuery("");
                  }
                }}
                placeholder={placeholder}
                autoFocus
                className="h-9 w-full rounded-lg border border-border bg-card pr-8 pl-9 text-[12.5px] text-foreground shadow-xs placeholder:text-muted-foreground outline-none transition-colors focus:border-ring"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  className="absolute right-2.5 cursor-pointer text-muted-foreground transition-colors hover:text-foreground"
                >
                  <HugeiconsIcon icon={Cancel01Icon} size={14} />
                </button>
              )}
            </div>

            <CommandList className="max-h-none overflow-visible">
              {parsed.mode === "commands" ? (
                rankedCommands.length === 0 ? (
                  <EmptyHint />
                ) : (
                  <div className="flex flex-col gap-5">
                    {COMMAND_GROUPS.map((group) => {
                      const rows = rankedCommands.filter(
                        (a) => a.group === group,
                      );
                      if (rows.length === 0) return null;
                      return (
                        <CommandGroup
                          key={group}
                          heading={t(`commandPalette.groups.${group}`)}
                          className="p-0 **:[[cmdk-group-heading]]:px-0.5 **:[[cmdk-group-heading]]:pt-0 **:[[cmdk-group-heading]]:pb-2 **:[[cmdk-group-heading]]:text-[12px] **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground **:[[cmdk-group-items]]:overflow-hidden **:[[cmdk-group-items]]:rounded-lg **:[[cmdk-group-items]]:border **:[[cmdk-group-items]]:border-border **:[[cmdk-group-items]]:bg-card **:[[cmdk-group-items]]:divide-y **:[[cmdk-group-items]]:divide-border/60 **:[[cmdk-group-items]]:shadow-xs"
                        >
                          {rows.map((item) => (
                            <ActionItem
                              key={item.id}
                              item={item}
                              shortcutTokens={formatShortcutTokens(
                                item.shortcutId,
                                userShortcuts,
                              )}
                              onRun={() => runCommand(item)}
                            />
                          ))}
                        </CommandGroup>
                      );
                    })}
                  </div>
                )
              ) : parsed.mode === "content" ? (
                <CommandGroup
                  heading={t("commandPalette.contents")}
                  className="p-0 **:[[cmdk-group-heading]]:px-0.5 **:[[cmdk-group-heading]]:pt-0 **:[[cmdk-group-heading]]:pb-2 **:[[cmdk-group-heading]]:text-[12px] **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground **:[[cmdk-group-items]]:overflow-hidden **:[[cmdk-group-items]]:rounded-lg **:[[cmdk-group-items]]:border **:[[cmdk-group-items]]:border-border **:[[cmdk-group-items]]:bg-card **:[[cmdk-group-items]]:divide-y **:[[cmdk-group-items]]:divide-border/60 **:[[cmdk-group-items]]:shadow-xs"
                >
                  {!workspaceRoot ? (
                    <StatusItem label={t("commandPalette.noWorkspaceRoot")} />
                  ) : parsed.term.length < CONTENT_SEARCH_MIN_QUERY ? (
                    <StatusItem label={t("commandPalette.typeMore")} />
                  ) : (
                    <AsyncBody
                      loading={content.loading}
                      error={content.error}
                      empty={content.results.length === 0}
                      emptyLabel={t("commandPalette.noMatches")}
                      onRetry={content.retry}
                    >
                      {content.results.map((hit) => (
                        <CommandItem
                          key={`${hit.path}:${hit.line}`}
                          value={`content:${hit.path}:${hit.line}`}
                          onSelect={() => openContent(hit.path, hit.line)}
                          className="rounded-none px-3 py-2 text-[12.5px] font-normal data-selected:bg-accent data-selected:text-foreground"
                        >
                          <img
                            src={fileIconUrl(basename(hit.rel))}
                            alt=""
                            className="size-4 shrink-0"
                          />
                          <span className="min-w-0 flex-1 truncate font-mono text-[11.5px]">
                            {hit.text.trim()}
                          </span>
                          <span
                            data-slot="command-shortcut"
                            className="ml-auto max-w-60 shrink-0 truncate font-mono text-[11px] text-muted-foreground"
                          >
                            {hit.rel}:{hit.line}
                          </span>
                        </CommandItem>
                      ))}
                    </AsyncBody>
                  )}
                </CommandGroup>
              ) : parsed.mode === "history" ? (
                <CommandGroup
                  heading={t("commandPalette.commandHistory")}
                  className="p-0 **:[[cmdk-group-heading]]:px-0.5 **:[[cmdk-group-heading]]:pt-0 **:[[cmdk-group-heading]]:pb-2 **:[[cmdk-group-heading]]:text-[12px] **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground **:[[cmdk-group-items]]:overflow-hidden **:[[cmdk-group-items]]:rounded-lg **:[[cmdk-group-items]]:border **:[[cmdk-group-items]]:border-border **:[[cmdk-group-items]]:bg-card **:[[cmdk-group-items]]:divide-y **:[[cmdk-group-items]]:divide-border/60 **:[[cmdk-group-items]]:shadow-xs"
                >
                  {!insertCommand ? (
                    <StatusItem
                      label={t("commandPalette.openTerminalForHistory")}
                    />
                  ) : (
                    <AsyncBody
                      loading={history.loading}
                      error={history.error}
                      empty={history.results.length === 0}
                      emptyLabel={t("commandPalette.noHistory")}
                      onRetry={history.retry}
                    >
                      {history.results.map((cmd) => (
                        <CommandItem
                          key={`hist:${cmd}`}
                          value={`hist:${cmd}`}
                          onSelect={() => runHistory(cmd)}
                          className="rounded-none px-3 py-2 text-[12.5px] font-normal data-selected:bg-accent data-selected:text-foreground"
                        >
                          <HugeiconsIcon
                            icon={TerminalIcon}
                            size={14}
                            strokeWidth={1.75}
                            className="text-muted-foreground"
                          />
                          <span className="min-w-0 flex-1 truncate font-mono text-[11.5px]">
                            {cmd}
                          </span>
                        </CommandItem>
                      ))}
                    </AsyncBody>
                  )}
                </CommandGroup>
              ) : (
                <CommandGroup
                  heading={t("commandPalette.searchModes")}
                  className="p-0 **:[[cmdk-group-heading]]:px-0.5 **:[[cmdk-group-heading]]:pt-0 **:[[cmdk-group-heading]]:pb-2 **:[[cmdk-group-heading]]:text-[12px] **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-muted-foreground **:[[cmdk-group-items]]:overflow-hidden **:[[cmdk-group-items]]:rounded-lg **:[[cmdk-group-items]]:border **:[[cmdk-group-items]]:border-border **:[[cmdk-group-items]]:bg-card **:[[cmdk-group-items]]:divide-y **:[[cmdk-group-items]]:divide-border/60 **:[[cmdk-group-items]]:shadow-xs"
                >
                  {MODE_HINTS.map((hint) => (
                    <CommandItem
                      key={hint.sigil}
                      value={`hint:${hint.sigil}`}
                      onSelect={() => setQuery(hint.sigil)}
                      className="rounded-none px-3 py-2 text-[12.5px] font-normal data-selected:bg-accent data-selected:text-foreground"
                    >
                      <kbd className="rounded border border-border/70 bg-background/70 px-1.5 py-0.5 font-mono text-[11px] text-foreground/80">
                        {hint.sigil}
                      </kbd>
                      <span>{t(hint.labelKey)}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
            </CommandList>
          </div>
        </div>
      </Command>
    </div>
  );
}

function rankCommands(
  items: PaletteItem[],
  term: string,
  mru: Record<string, number>,
  translateGroup: (group: PaletteItem["group"]) => string,
): PaletteItem[] {
  if (!term) {
    return [...items].sort((a, b) => mruRank(mru, b.id) - mruRank(mru, a.id));
  }
  const scored: { item: PaletteItem; s: number }[] = [];
  for (const item of items) {
    const s = fuzzyBest(term, [
      item.title,
      item.group,
      translateGroup(item.group),
      ...(item.keywords ?? []),
    ]);
    if (s !== null) scored.push({ item, s });
  }
  scored.sort(
    (a, b) => b.s - a.s || mruRank(mru, b.item.id) - mruRank(mru, a.item.id),
  );
  return scored.map((x) => x.item);
}

function ActionItem({
  item,
  shortcutTokens,
  onRun,
}: {
  item: PaletteItem;
  shortcutTokens: string[];
  onRun: () => void;
}) {
  return (
    <CommandItem
      value={`cmd:${item.id}`}
      disabled={!!item.disabledReason}
      onSelect={onRun}
      className="rounded-none px-3 py-2 text-[12.5px] font-medium data-[disabled=true]:opacity-45 data-selected:bg-accent data-selected:text-foreground"
    >
      {item.icon ? (
        <HugeiconsIcon
          icon={item.icon}
          size={14}
          strokeWidth={1.75}
          className="text-muted-foreground"
        />
      ) : null}
      <span className="truncate">{item.title}</span>
      {item.disabledReason ? (
        <span
          data-slot="command-shortcut"
          className="ml-auto shrink-0 text-[11px] font-normal text-muted-foreground"
        >
          {item.disabledReason}
        </span>
      ) : item.trailing ? (
        <span
          data-slot="command-shortcut"
          className="ml-auto shrink-0 text-[11px] font-normal text-muted-foreground"
        >
          {item.trailing}
        </span>
      ) : shortcutTokens.length > 0 ? (
        <span
          data-slot="command-shortcut"
          className="ml-auto flex shrink-0 items-center gap-1"
        >
          {shortcutTokens.map((tok, i) => (
            <kbd
              key={`${tok}-${i}`}
              className="rounded border border-border/70 bg-background/70 px-1.5 py-0.5 font-mono text-[10.5px] font-normal text-muted-foreground"
            >
              {tok}
            </kbd>
          ))}
        </span>
      ) : null}
    </CommandItem>
  );
}

function AsyncBody({
  loading,
  error,
  empty,
  emptyLabel,
  onRetry,
  children,
}: {
  loading: boolean;
  error: string | null;
  empty: boolean;
  emptyLabel: string;
  onRetry: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  if (error) {
    return (
      <>
        <StatusItem label={t("commandPalette.searchFailed")} tone="error" />
        <CommandItem
          value="retry"
          onSelect={onRetry}
          className="rounded-none px-3 py-2 text-[12.5px] font-medium data-selected:bg-accent data-selected:text-foreground"
        >
          <span>{t("commandPalette.retry")}</span>
        </CommandItem>
      </>
    );
  }
  if (empty && loading) {
    return <StatusItem label={t("commandPalette.searching")} />;
  }
  if (empty) return <StatusItem label={emptyLabel} />;
  return <>{children}</>;
}

function StatusItem({
  label,
  tone = "muted",
}: {
  label: string;
  tone?: "muted" | "error";
}) {
  return (
    <CommandItem
      value={`status:${label}`}
      disabled
      className="rounded-none px-3 py-2.5 text-[12px] font-normal data-[disabled=true]:opacity-100"
    >
      {tone === "error" ? (
        <HugeiconsIcon
          icon={AlertCircleIcon}
          size={14}
          strokeWidth={1.75}
          className="text-destructive"
        />
      ) : null}
      <span
        className={
          tone === "error" ? "text-destructive" : "text-muted-foreground"
        }
      >
        {label}
      </span>
    </CommandItem>
  );
}

function EmptyHint() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-border bg-card px-4 py-10 text-center text-[12.5px] text-muted-foreground shadow-xs">
      <HugeiconsIcon icon={CommandIcon} size={18} strokeWidth={1.5} />
      <span>{t("commandPalette.emptyHint")}</span>
    </div>
  );
}

function basename(rel: string): string {
  const parts = rel.split(/[\\/]/);
  return parts[parts.length - 1] || rel;
}

function formatShortcutTokens(
  shortcutId: ShortcutId | undefined,
  userShortcuts: Record<ShortcutId, KeyBinding[]>,
): string[] {
  if (!shortcutId) return [];
  const shortcut = SHORTCUTS_BY_ID.get(shortcutId);
  const bindings = userShortcuts[shortcutId] ?? shortcut?.defaultBindings;
  return getBindingTokens(bindings?.[0]);
}
