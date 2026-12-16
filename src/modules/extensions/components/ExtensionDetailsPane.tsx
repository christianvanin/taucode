// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import { useEffect, useMemo, useState, type JSX } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useTheme } from "@/modules/theme";
import { useTranslation } from "@/modules/i18n";
import { formatStarCount, useExtensionsStore } from "../store";
import { getExtensionIconPath, resolveExtensionText, type ExtensionInfo } from "../types";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Copy01Icon,
  Tick01Icon,
  PackageIcon,
  Download01Icon,
  Delete02Icon,
  File01Icon,
  LinkSquare02Icon,
} from "@hugeicons/core-free-icons";

interface ExtensionDetailsPaneProps {
  extension: ExtensionInfo;
  onClose?: () => void;
  onOpenFile?: (path: string, pin?: boolean, line?: number, customTitle?: string) => void;
}

function parseGithubOwnerRepo(url: string): { owner: string; repo: string } | null {
  const clean = url.trim().replace(/\/+$/, "").replace(/\.git$/i, "");
  const m = clean.match(/github\.com\/([^/]+)\/([^/]+)/i);
  if (!m) return null;
  return { owner: m[1], repo: m[2] };
}

function renderInlineMarkdown(text: string): (string | JSX.Element)[] {
  const tokens: (string | JSX.Element)[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push(text.slice(lastIdx, match.index));
    }
    const raw = match[0];
    if (raw.startsWith("**") && raw.endsWith("**")) {
      tokens.push(
        <strong key={key++} className="font-semibold text-foreground">
          {raw.slice(2, -2)}
        </strong>,
      );
    } else if (raw.startsWith("`") && raw.endsWith("`")) {
      tokens.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded bg-muted/80 font-mono text-[11.5px] text-foreground"
        >
          {raw.slice(1, -1)}
        </code>,
      );
    } else if (raw.startsWith("[")) {
      const lm = raw.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (lm) {
        const label = lm[1];
        const href = lm[2];
        tokens.push(
          <button
            key={key++}
            type="button"
            onClick={() => {
              if (href.startsWith("http://") || href.startsWith("https://")) {
                void openUrl(href);
              }
            }}
            className="text-primary hover:underline cursor-pointer inline"
          >
            {label}
          </button>,
        );
      }
    }
    lastIdx = match.index + raw.length;
  }
  if (lastIdx < text.length) {
    tokens.push(text.slice(lastIdx));
  }
  return tokens;
}

function ReadmeContent({
  markdown,
  baseDir,
  remoteBaseUrl,
}: {
  markdown: string;
  baseDir: string;
  remoteBaseUrl: string | null;
}) {
  const nodes = useMemo(() => {
    const lines = markdown.replace(/\r\n/g, "\n").split("\n");
    const out: JSX.Element[] = [];
    let inCode = false;
    let codeLines: string[] = [];
    let listItems: string[] = [];
    let key = 0;

    const flushList = () => {
      if (listItems.length === 0) return;
      out.push(
        <ul key={key++} className="list-disc pl-5 space-y-1.5 text-[13px] text-muted-foreground my-2.5">
          {listItems.map((li, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInlineMarkdown(li)}
            </li>
          ))}
        </ul>,
      );
      listItems = [];
    };

    const resolveImgSrc = (src: string) => {
      if (src.startsWith("http://") || src.startsWith("https://") || src.startsWith("data:")) {
        return src;
      }
      const clean = src.replace(/^\.?\//, "");
      if (remoteBaseUrl) {
        return `${remoteBaseUrl}/${clean}`;
      }
      return convertFileSrc(`${baseDir.replace(/[\\/]+$/, "")}/${clean}`.replace(/\\/g, "/"));
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (line.trim().startsWith("```")) {
        flushList();
        if (!inCode) {
          inCode = true;
          codeLines = [];
        } else {
          out.push(
            <pre
              key={key++}
              className="my-3 p-3.5 rounded-lg bg-muted/40 border border-border/50 overflow-x-auto font-mono text-[11.5px] leading-relaxed text-foreground/90"
            >
              <code>{codeLines.join("\n")}</code>
            </pre>,
          );
          inCode = false;
          codeLines = [];
        }
        continue;
      }

      if (inCode) {
        codeLines.push(line);
        continue;
      }

      const trimmed = line.trim();
      if (!trimmed) {
        flushList();
        continue;
      }

      if (trimmed === "---" || trimmed === "***") {
        flushList();
        out.push(<hr key={key++} className="my-5 border-border/50" />);
        continue;
      }

      const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (imgMatch) {
        flushList();
        out.push(
          <figure key={key++} className="my-4">
            <img
              src={resolveImgSrc(imgMatch[2])}
              alt={imgMatch[1]}
              className="w-full max-w-2xl rounded-lg border border-border/60 object-cover"
            />
          </figure>,
        );
        continue;
      }

      if (trimmed.startsWith("# ")) {
        flushList();
        // Skip duplicate H1 matching extension title if it's the very first line
        if (out.length === 0) continue;
        out.push(
          <h2 key={key++} className="text-base font-semibold text-foreground mt-6 mb-2">
            {renderInlineMarkdown(trimmed.slice(2))}
          </h2>,
        );
        continue;
      }

      if (trimmed.startsWith("## ")) {
        flushList();
        out.push(
          <h3 key={key++} className="text-sm font-semibold text-foreground mt-6 mb-2 pb-1.5 border-b border-border/40">
            {renderInlineMarkdown(trimmed.slice(3))}
          </h3>,
        );
        continue;
      }

      if (trimmed.startsWith("### ")) {
        flushList();
        out.push(
          <h4 key={key++} className="text-[13px] font-semibold text-foreground mt-4 mb-1.5">
            {renderInlineMarkdown(trimmed.slice(4))}
          </h4>,
        );
        continue;
      }

      if (trimmed.startsWith("> ")) {
        flushList();
        out.push(
          <blockquote
            key={key++}
            className="my-3 pl-3.5 border-l-2 border-border text-[12.5px] text-muted-foreground leading-relaxed"
          >
            {renderInlineMarkdown(trimmed.slice(2))}
          </blockquote>,
        );
        continue;
      }

      if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
        listItems.push(trimmed.slice(2));
        continue;
      }

      const numMatch = trimmed.match(/^\d+\.\s+(.+)$/);
      if (numMatch) {
        listItems.push(numMatch[1]);
        continue;
      }

      flushList();
      out.push(
        <p key={key++} className="text-[13px] text-muted-foreground leading-relaxed my-2">
          {renderInlineMarkdown(trimmed)}
        </p>,
      );
    }

    flushList();
    return out;
  }, [markdown, baseDir, remoteBaseUrl]);

  return <div className="space-y-1">{nodes}</div>;
}

export function ExtensionDetailsPane({
  extension,
  onClose,
  onOpenFile,
}: ExtensionDetailsPaneProps) {
  const { resolvedMode } = useTheme();
  const { language } = useTranslation();
  const toggleExtension = useExtensionsStore((s) => s.toggleExtension);
  const uninstallExtension = useExtensionsStore((s) => s.uninstallExtension);
  const awesomeExtensions = useExtensionsStore((s) => s.awesomeExtensions);
  const repoStars = useExtensionsStore((s) => s.repoStars);
  const availableUpdate = useExtensionsStore((s) => s.availableUpdates[extension.id]);
  const updatingId = useExtensionsStore((s) => s.updatingId);
  const updateExtension = useExtensionsStore((s) => s.updateExtension);

  const [activeTab, setActiveTab] = useState<"overview" | "contributions">("overview");
  const [toggling, setToggling] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);
  const [readme, setReadme] = useState<{ text: string; remoteBaseUrl: string | null } | null>(null);
  const [readmeLoading, setReadmeLoading] = useState(true);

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

  const awesomeMatch = awesomeExtensions.find((a) => a.id === extension.id);
  const repoUrl = awesomeMatch?.repoUrl || (extension.homepage?.includes("github.com/") ? extension.homepage : "") || "";
  const stars = repoUrl ? repoStars[repoUrl] : undefined;
  const iconPath = getExtensionIconPath(extension, resolvedMode);
  const manifestPath = `${extension.dir_path.replace(/[\\/]+$/, "")}/taucode-extension.json`;

  const tabs = extension.contributes?.tabs ?? [];
  const skills = extension.contributes?.skills ?? [];
  const mcpServers = Object.entries(extension.contributes?.mcpServers ?? {});
  const commands = extension.contributes?.commands ?? [];
  const overlays = extension.contributes?.overlays ?? [];

  useEffect(() => {
    let cancelled = false;
    setReadmeLoading(true);
    setReadme(null);

    const loadReadme = async () => {
      // 1. Try local README.md inside extension folder
      try {
        const localUrl = convertFileSrc(
          `${extension.dir_path.replace(/[\\/]+$/, "")}/README.md`.replace(/\\/g, "/"),
        );
        const res = await fetch(localUrl, { cache: "no-store" });
        if (res.ok) {
          const text = await res.text();
          if (!cancelled && text.trim()) {
            setReadme({ text, remoteBaseUrl: null });
            setReadmeLoading(false);
            return;
          }
        }
      } catch {
        // fallback to GitHub README
      }

      // 2. Fallback to GitHub repository README.md
      if (repoUrl) {
        const parsed = parseGithubOwnerRepo(repoUrl);
        if (parsed) {
          const remoteBase = `https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/main`;
          try {
            const res = await fetch(`${remoteBase}/README.md`, { cache: "no-store" });
            if (res.ok) {
              const text = await res.text();
              if (!cancelled && text.trim()) {
                setReadme({ text, remoteBaseUrl: remoteBase });
                setReadmeLoading(false);
                return;
              }
            }
          } catch {
            // no remote README available
          }
        }
      }

      if (!cancelled) {
        setReadmeLoading(false);
      }
    };

    void loadReadme();
    return () => {
      cancelled = true;
    };
  }, [extension.dir_path, repoUrl]);

  const handleToggle = async (enabled: boolean) => {
    setToggling(true);
    try {
      await toggleExtension(extension.id, enabled);
    } finally {
      setToggling(false);
    }
  };

  const handleUninstall = async () => {
    setDeleting(true);
    try {
      await uninstallExtension(extension.id);
      onClose?.();
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const handleCopyPath = () => {
    navigator.clipboard?.writeText(extension.dir_path).then(() => {
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 1400);
    });
  };

  const totalContribs = tabs.length + mcpServers.length + skills.length + commands.length + overlays.length;

  return (
    <div className="w-full h-full overflow-y-auto bg-background text-foreground select-text">
      {/* Top Hero Header */}
      <div className="border-b border-border/60 px-8 pt-7 pb-5">
        <div className="flex items-start justify-between gap-6">
          <div className="flex items-start gap-4 min-w-0">
            <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden">
              {iconPath ? (
                <img
                  src={convertFileSrc(iconPath)}
                  alt={title}
                  className="size-full object-contain"
                />
              ) : (
                <HugeiconsIcon icon={PackageIcon} size={32} className="text-muted-foreground" />
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl font-semibold tracking-tight text-foreground">
                  {title}
                </h1>
                <span className="text-xs font-mono text-muted-foreground">
                  v{extension.version}
                </span>
                {stars !== undefined && (
                  <span
                    className="inline-flex items-center gap-1 text-xs font-mono text-muted-foreground"
                    title="GitHub Stars"
                  >
                    <svg viewBox="0 0 16 16" fill="currentColor" className="size-3.5 shrink-0 text-amber-400" aria-hidden="true">
                      <path d="M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Z" />
                    </svg>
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
              </div>

              {description && (
                <p className="text-[13px] text-muted-foreground leading-relaxed pt-1 max-w-3xl">
                  {description}
                </p>
              )}
            </div>
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-2.5 shrink-0 pt-0.5 select-none">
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
              disabled={toggling || deleting}
            />

            {confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={handleUninstall}
                  disabled={deleting}
                  className="h-7 px-2.5 text-xs cursor-pointer"
                >
                  {deleting ? "..." : "Conferma"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                  className="h-7 px-2 text-xs cursor-pointer"
                >
                  Annulla
                </Button>
              </div>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmDelete(true)}
                disabled={toggling || deleting}
                className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                title="Disinstalla estensione"
              >
                <HugeiconsIcon icon={Delete02Icon} size={14} />
              </Button>
            )}
          </div>
        </div>

        {/* Sub-Tabs Navigation */}
        <div className="flex items-center gap-5 mt-5 -mb-5 select-none">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`pb-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
              activeTab === "overview"
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Panoramica
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("contributions")}
            className={`pb-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
              activeTab === "contributions"
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Contributi ({totalContribs})
          </button>
        </div>
      </div>

      {/* Main Two-Column Body */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] min-h-[calc(100%-160px)]">
        {/* Left Main Content */}
        <div className="px-8 py-6 min-w-0">
          {activeTab === "overview" ? (
            readmeLoading ? (
              <p className="text-xs text-muted-foreground">Caricamento panoramica...</p>
            ) : readme ? (
              <ReadmeContent
                markdown={readme.text}
                baseDir={extension.dir_path}
                remoteBaseUrl={readme.remoteBaseUrl}
              />
            ) : (
              <div className="space-y-4">
                <p className="text-[13px] text-muted-foreground leading-relaxed">
                  {description || "Nessuna documentazione README disponibile per questa estensione."}
                </p>
                {totalContribs > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("contributions")}
                    className="text-xs text-primary hover:underline cursor-pointer"
                  >
                    Visualizza i {totalContribs} contributi registrati &rarr;
                  </button>
                )}
              </div>
            )
          ) : (
            <div className="divide-y divide-border/50 text-xs">
              {/* File Viewer & Tabs */}
              <section className="pb-5 space-y-2.5">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  File Viewer &amp; Tab ({tabs.length})
                </h2>
                {tabs.length === 0 ? (
                  <p className="text-muted-foreground">Nessuna tab registrata.</p>
                ) : (
                  <div className="space-y-2">
                    {tabs.map((tab) => (
                      <div key={tab.id} className="flex items-center justify-between gap-4 py-1">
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
                )}
              </section>

              {/* MCP Servers */}
              <section className="py-5 space-y-2.5">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  MCP Servers ({mcpServers.length})
                </h2>
                {mcpServers.length === 0 ? (
                  <p className="text-muted-foreground">Nessun server MCP registrato.</p>
                ) : (
                  <div className="space-y-2.5">
                    {mcpServers.map(([srvName, srv]) => (
                      <div key={srvName} className="space-y-0.5 py-1">
                        <div className="font-mono font-medium text-foreground">{srvName}</div>
                        <div className="font-mono text-[11px] text-muted-foreground break-all">
                          {srv.command} {(srv.args ?? []).join(" ")}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* AI Skills */}
              <section className="py-5 space-y-2.5">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  AI Skills ({skills.length})
                </h2>
                {skills.length === 0 ? (
                  <p className="text-muted-foreground">Nessuna skill AI registrata.</p>
                ) : (
                  <div className="space-y-2">
                    {skills.map((sk) => {
                      const skillMd = `${extension.dir_path.replace(/[\\/]+$/, "")}/${sk.path.replace(/^[\\/]+/, "")}/SKILL.md`;
                      return (
                        <div key={sk.name} className="flex items-center justify-between gap-4 py-1">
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
                )}
              </section>

              {(commands.length > 0 || overlays.length > 0) && (
                <section className="pt-5 space-y-2">
                  <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Comandi &amp; Overlay
                  </h2>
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
                </section>
              )}
            </div>
          )}
        </div>

        {/* Right Metadata Sidebar */}
        <aside className="border-t lg:border-t-0 lg:border-l border-border/50 px-6 py-6 space-y-6 text-xs">
          {/* Dettagli */}
          <div className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Dettagli
            </h3>
            <dl className="space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted-foreground">ID</dt>
                <dd className="font-mono text-[11px] text-foreground truncate">{extension.id}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted-foreground">Versione</dt>
                <dd className="font-mono text-[11px] text-foreground">v{extension.version}</dd>
              </div>
              {stars !== undefined && (
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-muted-foreground">Stelle GitHub</dt>
                  <dd className="font-mono text-[11px] text-foreground">{formatStarCount(stars)}</dd>
                </div>
              )}
              {extension.author && (
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-muted-foreground shrink-0">Autore</dt>
                  <dd className="text-foreground text-right truncate" title={extension.author}>
                    {extension.author}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* Riepilogo Contributi */}
          <div className="space-y-2.5 pt-4 border-t border-border/50">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Componenti
            </h3>
            <dl className="space-y-1.5">
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">File Viewer / Tab</dt>
                <dd className="font-mono text-foreground">{tabs.length}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">MCP Servers</dt>
                <dd className="font-mono text-foreground">{mcpServers.length}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">AI Skills</dt>
                <dd className="font-mono text-foreground">{skills.length}</dd>
              </div>
            </dl>
          </div>

          {/* Risorse */}
          <div className="space-y-2 pt-4 border-t border-border/50 select-none">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Risorse
            </h3>
            <div className="flex flex-col gap-1">
              {repoUrl && (
                <button
                  type="button"
                  onClick={() => void openUrl(repoUrl)}
                  className="flex items-center gap-2 py-1 text-left text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <HugeiconsIcon icon={LinkSquare02Icon} size={13} className="shrink-0" />
                  <span className="truncate">Repository GitHub</span>
                </button>
              )}
              {extension.homepage && extension.homepage !== repoUrl && (
                <button
                  type="button"
                  onClick={() => void openUrl(extension.homepage!)}
                  className="flex items-center gap-2 py-1 text-left text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <HugeiconsIcon icon={LinkSquare02Icon} size={13} className="shrink-0" />
                  <span className="truncate">Homepage</span>
                </button>
              )}
              {onOpenFile && (
                <button
                  type="button"
                  onClick={() => onOpenFile(manifestPath, true)}
                  className="flex items-center gap-2 py-1 text-left text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <HugeiconsIcon icon={File01Icon} size={13} className="shrink-0" />
                  <span>Apri taucode-extension.json</span>
                </button>
              )}
            </div>
          </div>

          {/* Posizione su disco */}
          <div className="space-y-2 pt-4 border-t border-border/50">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Percorso
              </h3>
              <button
                type="button"
                onClick={handleCopyPath}
                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer select-none"
              >
                <HugeiconsIcon icon={copiedPath ? Tick01Icon : Copy01Icon} size={12} />
                <span>{copiedPath ? "Copiato" : "Copia"}</span>
              </button>
            </div>
            <code className="block font-mono text-[11px] text-muted-foreground break-all leading-relaxed">
              {extension.dir_path}
            </code>
          </div>
        </aside>
      </div>
    </div>
  );
}
