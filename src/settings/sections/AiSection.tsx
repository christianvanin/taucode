// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import { useEffect, useState, useCallback, useMemo } from "react";
import { useTranslation } from "@/modules/i18n";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open as openDialog } from "@tauri-apps/plugin-dialog";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { SectionHeader } from "../components/SectionHeader";
import {
  Download01Icon,
  Refresh01Icon,
  Loading03Icon,
  Add01Icon,
  Edit02Icon,
  Delete02Icon,
  Folder01Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  SourceCodeIcon,
  FolderUploadIcon,
  FileUploadIcon,
  ServerStack03Icon,
  PackageIcon,
  Search01Icon,
  Cancel01Icon,
  Settings01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { listen } from "@tauri-apps/api/event";
import { useSpaces } from "@/modules/spaces";
import { cn } from "@/lib/utils";
import {
  type SkillInfo,
  type McpServerInfo,
  type SkillProjectInfo,
  openSkillAsWorkspace,
  isTaucodeBuiltinSkill,
  isAntigravityDefaultSkill,
} from "@/modules/antigravity/skillUtils";

interface ImportSkillResult {
  count: number;
  skills: SkillInfo[];
  imported_skills?: SkillInfo[];
  errors: string[];
}

interface AntigravityStatus {
  installed: boolean;
  version: string | null;
  latest_version: string | null;
  update_available: boolean;
  executable_path: string | null;
}

interface AntigravityDownloadProgress {
  downloaded: number;
  total: number | null;
  percentage: number;
  phase: "downloading" | "installing" | "completed";
}

export function AiSection() {
  const { t } = useTranslation();
  const activeWorkspaceRoot = useSpaces(
    (s) => s.spaces.find((sp) => sp.id === s.activeId)?.root ?? null,
  );
  const [status, setStatus] = useState<AntigravityStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [downloadProgress, setDownloadProgress] =
    useState<AntigravityDownloadProgress | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [skills, setSkills] = useState<SkillInfo[]>([]);
  const [skillsLoading, setSkillsLoading] = useState(true);
  const [skillQuery, setSkillQuery] = useState("");

  // Stato espansione cartelle (default chiuse)
  const [expandedFolders, setExpandedFolders] = useState<
    Record<string, boolean>
  >({});

  const [creatingSkill, setCreatingSkill] = useState(false);
  const [importingSkill, setImportingSkill] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Modale Rinomina Cartella
  const [renameDialogOpen, setRenameDialogOpen] = useState(false);
  const [folderToRename, setFolderToRename] = useState("");
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingFolder, setRenamingFolder] = useState(false);

  // Modale Nuova Cartella
  const [newFolderDialogOpen, setNewFolderDialogOpen] = useState(false);
  const [createFolderName, setCreateFolderName] = useState("");

  // Modale conferma eliminazione skill
  const [skillToDelete, setSkillToDelete] = useState<SkillInfo | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Stato Server MCP
  const [mcpServers, setMcpServers] = useState<McpServerInfo[]>([]);
  const [mcpLoading, setMcpLoading] = useState(true);
  const [mcpQuery, setMcpQuery] = useState("");
  const [expandedMcpFolders, setExpandedMcpFolders] = useState<
    Record<string, boolean>
  >({});
  const [serverToDelete, setServerToDelete] = useState<McpServerInfo | null>(
    null,
  );
  const [deletingServer, setDeletingServer] = useState(false);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError(null);
    try {
      const res = await invoke<AntigravityStatus>("get_antigravity_status");
      setStatus(res);
    } catch (e) {
      setStatusError(String(e));
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const loadSkills = useCallback(async () => {
    setSkillsLoading(true);
    try {
      const res = await invoke<SkillInfo[]>("list_antigravity_skills");
      setSkills(res);
    } catch (e) {
      console.error("Errore caricamento skill:", e);
    } finally {
      setSkillsLoading(false);
    }
  }, []);

  const loadMcpServers = useCallback(async () => {
    setMcpLoading(true);
    try {
      const res = await invoke<McpServerInfo[]>("list_mcp_servers", {
        workspaceRoot: activeWorkspaceRoot,
      });
      setMcpServers(res);
    } catch (e) {
      console.error("Errore caricamento server MCP:", e);
    } finally {
      setMcpLoading(false);
    }
  }, [activeWorkspaceRoot]);

  useEffect(() => {
    void loadStatus();
    void loadSkills();
    void loadMcpServers();

    const handleFocus = () => {
      void loadStatus();
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);

    const unlistenPromise = listen("terax:extensions-updated", () => {
      void loadSkills();
      void loadMcpServers();
    });

    const unlistenStatusPromise = listen("terax:antigravity-updated", () => {
      void loadStatus();
    });

    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
      unlistenPromise.then((fn) => fn());
      unlistenStatusPromise.then((fn) => fn());
    };
  }, [loadStatus, loadSkills, loadMcpServers]);

  const groupedSkills = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    const map: Record<string, SkillInfo[]> = {};
    for (const skill of skills) {
      const isBuiltin =
        isTaucodeBuiltinSkill(skill.name) ||
        isTaucodeBuiltinSkill(skill.path) ||
        skill.folder?.toLowerCase() === "built-in" ||
        skill.folder?.toLowerCase() === "builtin";

      const isAntigravity =
        !isBuiltin &&
        (isAntigravityDefaultSkill(skill.name) ||
          isAntigravityDefaultSkill(skill.path) ||
          skill.folder?.toLowerCase() === "antigravity" ||
          skill.is_default);

      const folder =
        skill.extension_name || skill.extension_id
          ? (skill.extension_name || skill.extension_id)!
          : isBuiltin
            ? "Built-in"
            : isAntigravity
              ? "Antigravity"
              : skill.folder?.trim() || "Generali";

      if (q) {
        const matches =
          skill.name.toLowerCase().includes(q) ||
          (skill.description?.toLowerCase().includes(q) ?? false) ||
          folder.toLowerCase().includes(q);
        if (!matches) continue;
      }

      if (!map[folder]) map[folder] = [];
      map[folder].push(skill);
    }
    return map;
  }, [skills, skillQuery]);

  const folders = useMemo(() => {
    const keys = Object.keys(groupedSkills);
    return keys.sort((a, b) => {
      if (a === "Built-in") return -1;
      if (b === "Built-in") return 1;
      if (a === "Antigravity") return -1;
      if (b === "Antigravity") return 1;
      const aIsExt = groupedSkills[a]?.some((s) =>
        Boolean(s.extension_id || s.extension_name),
      );
      const bIsExt = groupedSkills[b]?.some((s) =>
        Boolean(s.extension_id || s.extension_name),
      );
      if (!aIsExt && bIsExt) return -1;
      if (aIsExt && !bIsExt) return 1;
      if (a === "Generali") return -1;
      if (b === "Generali") return 1;
      return a.localeCompare(b);
    });
  }, [groupedSkills]);

  const activeSkillsCount = useMemo(
    () => skills.filter((s) => s.enabled).length,
    [skills],
  );

  const groupedMcp = useMemo(() => {
    const q = mcpQuery.trim().toLowerCase();
    const map: Record<string, McpServerInfo[]> = {};
    for (const server of mcpServers) {
      const folder =
        server.source_label ||
        (server.extension_name || server.extension_id
          ? (server.extension_name || server.extension_id)!
          : "Antigravity (Globali)");
      if (q) {
        const target =
          server.transport === "sse" || server.transport === "http"
            ? server.url || ""
            : `${server.command} ${server.args.join(" ")}`;
        const matches =
          server.name.toLowerCase().includes(q) ||
          folder.toLowerCase().includes(q) ||
          target.toLowerCase().includes(q);
        if (!matches) continue;
      }
      if (!map[folder]) map[folder] = [];
      map[folder].push(server);
    }
    return map;
  }, [mcpServers, mcpQuery]);

  const mcpFolders = useMemo(() => {
    const keys = Object.keys(groupedMcp);
    const rankOf = (folder: string) => {
      const first = groupedMcp[folder]?.[0];
      if (!first) return 99;
      if (first.source === "antigravity-global") return 0;
      if (first.source === "workspace") return 1;
      if (first.source === "antigravity-plugin") return 2;
      return 3;
    };
    return keys.sort((a, b) => {
      const ra = rankOf(a);
      const rb = rankOf(b);
      if (ra !== rb) return ra - rb;
      return a.localeCompare(b);
    });
  }, [groupedMcp]);

  const toggleFolderExpand = useCallback((folder: string) => {
    setExpandedFolders((prev) => ({
      ...prev,
      [folder]: !prev[folder],
    }));
  }, []);

  const toggleMcpFolderExpand = useCallback((folder: string) => {
    setExpandedMcpFolders((prev) => ({
      ...prev,
      [folder]: !prev[folder],
    }));
  }, []);

  const handleToggleMcpFolder = async (folder: string) => {
    const folderServers = groupedMcp[folder] || [];
    if (folderServers.length === 0) return;
    const allEnabled = folderServers.every((s) => s.enabled);
    const newEnabled = !allEnabled;

    try {
      await Promise.all(
        folderServers.map((s) =>
          invoke("toggle_mcp_server", {
            name: s.name,
            enabled: newEnabled,
            sourcePath: s.source_path,
            sourcePaths: s.source_paths,
          }),
        ),
      );
      toast.success(
        newEnabled
          ? `Tutti i server MCP in "${folder}" sono stati attivati`
          : `Tutti i server MCP in "${folder}" sono stati disattivati`,
      );
      await loadMcpServers();
    } catch (e) {
      toast.error(`Errore aggiornamento server MCP in ${folder}: ${e}`);
    }
  };

  const handleInstallOrUpdate = async () => {
    setInstalling(true);
    setStatusError(null);
    setDownloadProgress(null);

    let unlisten: (() => void) | null = null;
    try {
      unlisten = await listen<AntigravityDownloadProgress>(
        "antigravity-download-progress",
        (event) => {
          setDownloadProgress(event.payload);
        },
      );

      await invoke("install_or_update_antigravity");
      toast.success("Antigravity installato e aggiornato con successo!");
      await loadStatus();
      try {
        await invoke("start_antigravity_backend");
      } catch (err) {
        console.warn("[AiSection] Backend start warning:", err);
      }
    } catch (e) {
      setStatusError(String(e));
      toast.error(`Errore installazione: ${e}`);
    } finally {
      if (unlisten) unlisten();
      setInstalling(false);
      setDownloadProgress(null);
    }
  };

  const handleDirectCreateSkill = async (targetFolder?: string) => {
    if (creatingSkill) return;
    setCreatingSkill(true);
    try {
      const project = await invoke<SkillProjectInfo>(
        "scaffold_antigravity_skill_project",
        {
          name: "",
          folder: targetFolder?.trim() || "Generali",
          description: undefined,
        },
      );
      await loadSkills();
      openSkillAsWorkspace({
        name: project.name,
        path: project.path,
        entryFile: project.entry_file,
      });
    } catch (e) {
      console.error("Errore creazione skill:", e);
    } finally {
      setCreatingSkill(false);
    }
  };

  const handleOpenSkillWorkspace = useCallback((skill: SkillInfo) => {
    const dir = skill.dir || skill.path.replace(/[\\/][^\\/]+$/, "");
    openSkillAsWorkspace({
      name: skill.name,
      path: dir,
      entryFile: skill.path,
    });
  }, []);

  const handleImportPaths = useCallback(
    async (paths: string[], targetFolder?: string) => {
      if (paths.length === 0) return;
      setImportingSkill(true);
      let totalImported = 0;
      const allErrors: string[] = [];
      const newlyImported: SkillInfo[] = [];

      for (const p of paths) {
        try {
          const res = await invoke<ImportSkillResult>(
            "import_antigravity_skills",
            {
              sourcePath: p,
              targetFolder: targetFolder?.trim() || undefined,
              overwrite: true,
            },
          );
          totalImported += res.count;
          setSkills(res.skills);
          if (res.imported_skills && res.imported_skills.length > 0) {
            newlyImported.push(...res.imported_skills);
          }
          if (res.errors && res.errors.length > 0) {
            allErrors.push(...res.errors);
          }
        } catch (e) {
          allErrors.push(String(e));
        }
      }

      if (totalImported > 0) {
        if (newlyImported.length === 1) {
          const single = newlyImported[0];
          toast.success(
            `Skill "${single.name}" importata e compilata con successo!`,
            {
              action: {
                label: "Apri Workspace",
                onClick: () => handleOpenSkillWorkspace(single),
              },
            },
          );
        } else {
          toast.success(
            `${totalImported} skill importate e compilate con successo!`,
          );
        }
        await loadSkills();
      }

      if (allErrors.length > 0) {
        toast.error(allErrors.join("\n"));
      }

      setImportingSkill(false);
    },
    [loadSkills, handleOpenSkillWorkspace],
  );

  const handleImportFolder = useCallback(
    async (targetFolder?: string) => {
      if (importingSkill) return;
      try {
        const selected = await openDialog({
          directory: true,
          multiple: false,
          title: "Seleziona cartella skill o raccolta di skill",
        });
        if (typeof selected === "string") {
          await handleImportPaths([selected], targetFolder);
        }
      } catch (e) {
        console.error("Errore selezione cartella:", e);
      }
    },
    [importingSkill, handleImportPaths],
  );

  const handleImportArchive = useCallback(
    async (targetFolder?: string) => {
      if (importingSkill) return;
      try {
        const selected = await openDialog({
          directory: false,
          multiple: false,
          title: "Seleziona archivio skill (.skill, .zip, .md)",
          filters: [
            {
              name: "Skill o Archivio",
              extensions: ["skill", "zip", "md"],
            },
          ],
        });
        if (typeof selected === "string") {
          await handleImportPaths([selected], targetFolder);
        }
      } catch (e) {
        console.error("Errore selezione archivio:", e);
      }
    },
    [importingSkill, handleImportPaths],
  );

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | null = null;

    void getCurrentWebview()
      .onDragDropEvent((e) => {
        const p = e.payload;
        if (p.type === "enter" || p.type === "over") {
          let lx = p.position.x;
          let ly = p.position.y;
          if (lx > window.innerWidth || ly > window.innerHeight) {
            const dpr = window.devicePixelRatio || 1;
            lx = lx / dpr;
            ly = ly / dpr;
          }
          const el = document.elementFromPoint(lx, ly) as HTMLElement | null;
          const isOver = Boolean(el?.closest("[data-skill-drop-zone]"));
          setIsDraggingOver(isOver);
          return;
        }
        if (p.type === "leave") {
          setIsDraggingOver(false);
          return;
        }
        if (p.type === "drop") {
          setIsDraggingOver(false);
          let lx = p.position.x;
          let ly = p.position.y;
          if (lx > window.innerWidth || ly > window.innerHeight) {
            const dpr = window.devicePixelRatio || 1;
            lx = lx / dpr;
            ly = ly / dpr;
          }
          const el = document.elementFromPoint(lx, ly) as HTMLElement | null;
          const dropZone = el?.closest("[data-skill-drop-zone]");
          if (!dropZone || p.paths.length === 0) return;

          const folderEl = el?.closest<HTMLElement>("[data-skill-folder]");
          const targetFolder =
            folderEl?.getAttribute("data-skill-folder") || undefined;

          void handleImportPaths(p.paths, targetFolder);
        }
      })
      .then((fn) => {
        if (disposed) fn();
        else unlisten = fn;
      })
      .catch((err) => console.error("[terax] skills drop listen failed:", err));

    return () => {
      disposed = true;
      setIsDraggingOver(false);
      unlisten?.();
    };
  }, [handleImportPaths]);

  const handleToggleSkill = async (skill: SkillInfo) => {
    const nextState = !skill.enabled;
    setSkills((prev) =>
      prev.map((s) =>
        s.name === skill.name ? { ...s, enabled: nextState } : s,
      ),
    );
    try {
      await invoke("toggle_antigravity_skill", {
        name: skill.name,
        enabled: nextState,
      });
    } catch (e) {
      console.error("Errore toggle skill:", e);
      await loadSkills();
    }
  };

  const handleToggleFolder = async (folder: string) => {
    const folderSkills = groupedSkills[folder] || [];
    const allEnabled =
      folderSkills.length > 0 && folderSkills.every((s) => s.enabled);
    const nextState = !allEnabled;

    setSkills((prev) =>
      prev.map((s) => {
        const sFolder = s.folder?.trim() || "Generali";
        return sFolder.toLowerCase() === folder.toLowerCase()
          ? { ...s, enabled: nextState }
          : s;
      }),
    );

    try {
      const updated = await invoke<SkillInfo[]>(
        "toggle_antigravity_skill_folder",
        {
          folder,
          enabled: nextState,
        },
      );
      setSkills(updated);
    } catch (e) {
      console.error("Errore toggle folder:", e);
      await loadSkills();
    }
  };

  const handleOpenRenameFolder = (folder: string) => {
    setFolderToRename(folder);
    setNewFolderName(folder);
    setRenameDialogOpen(true);
  };

  const handleRenameFolder = async () => {
    const clean = newFolderName.trim();
    if (!clean || clean.toLowerCase() === folderToRename.toLowerCase()) {
      setRenameDialogOpen(false);
      return;
    }
    setRenamingFolder(true);
    try {
      const updated = await invoke<SkillInfo[]>(
        "rename_antigravity_skill_folder",
        {
          oldFolder: folderToRename,
          newFolder: clean,
        },
      );
      setSkills(updated);
      setRenameDialogOpen(false);
    } catch (e) {
      console.error("Errore rinomina cartella:", e);
    } finally {
      setRenamingFolder(false);
    }
  };

  const handleConfirmNewFolder = () => {
    const clean = createFolderName.trim();
    if (!clean) return;
    setNewFolderDialogOpen(false);
    setCreateFolderName("");
    void handleDirectCreateSkill(clean);
  };

  const handleDeleteConfirm = async () => {
    if (!skillToDelete) return;
    setDeleting(true);
    const target = skillToDelete;
    setSkills((prev) =>
      prev.filter((s) => s.name !== target.name && s.dir !== target.dir),
    );
    try {
      await invoke("delete_antigravity_skill", {
        name: target.name,
        dir: target.dir,
      });
      toast.success(`Skill "${target.name}" eliminata con successo.`);
      setSkillToDelete(null);
      await loadSkills();
    } catch (e) {
      console.error("Errore eliminazione skill:", e);
      toast.error(`Impossibile eliminare la skill: ${e}`);
      await loadSkills();
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleMcpServer = async (server: McpServerInfo) => {
    try {
      await invoke("toggle_mcp_server", {
        name: server.name,
        enabled: !server.enabled,
        sourcePath: server.source_path,
        sourcePaths: server.source_paths,
      });
      await loadMcpServers();
      toast.success(
        `Server MCP "${server.name}" ${!server.enabled ? "attivato" : "disattivato"}`,
      );
    } catch (e) {
      toast.error(`Errore attivazione server MCP: ${e}`);
    }
  };

  const handleDeleteMcpServerConfirm = async () => {
    if (!serverToDelete) return;
    setDeletingServer(true);
    try {
      await invoke("delete_mcp_server", {
        name: serverToDelete.name,
        sourcePath: serverToDelete.source_path,
        sourcePaths: serverToDelete.source_paths,
      });
      toast.success(`Server MCP "${serverToDelete.name}" rimosso con successo`);
      setServerToDelete(null);
      await loadMcpServers();
    } catch (e) {
      toast.error(`Errore rimozione server MCP: ${e}`);
    } finally {
      setDeletingServer(false);
    }
  };

  const isFilteringSkills = skillQuery.trim().length > 0;
  const isFilteringMcp = mcpQuery.trim().length > 0;

  return (
    <div className="flex flex-col gap-7 pb-10 select-none">
      {/* SEZIONE 1: STATO MOTORE ANTIGRAVITY */}
      <section className="flex flex-col gap-3 border-b border-border/60 pb-6">
        <SectionHeader
          title={t("settings.ai.engineTitle")}
          description={t("settings.ai.engineDesc")}
        />

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-4 py-1">
            <div className="flex min-w-0 items-center gap-3">
              <img
                src="/antigravity/antigravity.svg"
                alt="Antigravity"
                className="size-5 shrink-0 object-contain"
              />
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-[12.5px] font-medium text-foreground">
                    {t("settings.ai.cliStatus")}
                  </span>
                  {!statusLoading && status?.installed && (
                    <span className="font-mono text-[11px] text-muted-foreground">
                      v{status.version || t("common.default")}
                    </span>
                  )}
                  {!statusLoading && status?.update_available && (
                    <span className="text-[11px] text-muted-foreground">
                      {t("settings.ai.updateAvailable", {
                        version: status.latest_version ?? "",
                      })}
                    </span>
                  )}
                </div>
                <span className="text-[10.5px] leading-relaxed text-muted-foreground">
                  {t("settings.ai.cliStatusDesc")}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {statusLoading ? (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <HugeiconsIcon
                    icon={Loading03Icon}
                    size={13}
                    className="animate-spin text-muted-foreground"
                  />
                  <span>{t("settings.ai.verifying")}</span>
                </div>
              ) : status?.installed ? (
                <>
                  <button
                    type="button"
                    title={t("settings.ai.refreshTooltip")}
                    disabled={statusLoading}
                    onClick={() => void loadStatus()}
                    className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
                  >
                    <HugeiconsIcon
                      icon={Refresh01Icon}
                      size={13}
                      className={statusLoading ? "animate-spin" : ""}
                    />
                  </button>
                  <Button
                    variant={status.update_available ? "default" : "outline"}
                    size="sm"
                    disabled={installing}
                    onClick={handleInstallOrUpdate}
                    className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs"
                  >
                    {installing ? (
                      <>
                        <HugeiconsIcon
                          icon={Loading03Icon}
                          size={12}
                          className="animate-spin"
                        />
                        {downloadProgress?.phase === "installing"
                          ? t("settings.ai.installing")
                          : downloadProgress?.percentage
                            ? `${Math.round(downloadProgress.percentage)}%`
                            : t("settings.ai.downloading")}
                      </>
                    ) : status.update_available ? (
                      <>
                        <HugeiconsIcon icon={Download01Icon} size={12} />
                        {t("settings.ai.updateBtn")}
                      </>
                    ) : (
                      t("settings.ai.reinstallBtn")
                    )}
                  </Button>
                </>
              ) : (
                <>
                  <span className="text-xs text-muted-foreground mr-1">
                    {t("settings.ai.notInstalled")}
                  </span>
                  <Button
                    size="sm"
                    disabled={installing}
                    onClick={handleInstallOrUpdate}
                    className="h-7 cursor-pointer gap-1.5 px-2.5 text-xs"
                  >
                    {installing ? (
                      <>
                        <HugeiconsIcon
                          icon={Loading03Icon}
                          size={12}
                          className="animate-spin"
                        />
                        {downloadProgress?.phase === "installing"
                          ? t("settings.ai.installing")
                          : downloadProgress?.percentage
                            ? `${Math.round(downloadProgress.percentage)}%`
                            : t("settings.ai.downloading")}
                      </>
                    ) : (
                      <>
                        <HugeiconsIcon icon={Download01Icon} size={12} />
                        {t("settings.ai.updateBtn")}
                      </>
                    )}
                  </Button>
                </>
              )}
              <button
                type="button"
                title={t("commandPalette.commands.openAntigravitySettings")}
                aria-label={t("commandPalette.commands.openAntigravitySettings")}
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent("terax:open-antigravity-settings"),
                  )
                }
                className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <HugeiconsIcon
                  icon={Settings01Icon}
                  size={14}
                  strokeWidth={1.75}
                />
              </button>
            </div>
          </div>

          {installing && (
            <div className="space-y-2 py-2">
              <div className="flex items-center justify-between text-[11.5px]">
                <span className="flex items-center gap-1.5 font-medium text-foreground">
                  <HugeiconsIcon
                    icon={Loading03Icon}
                    size={12}
                    className="animate-spin text-muted-foreground"
                  />
                  {downloadProgress?.phase === "installing"
                    ? t("settings.ai.installing")
                    : t("settings.ai.downloading")}
                </span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {downloadProgress?.total
                    ? `${(downloadProgress.downloaded / (1024 * 1024)).toFixed(1)} MB / ${(downloadProgress.total / (1024 * 1024)).toFixed(1)} MB (${Math.round(downloadProgress.percentage)}%)`
                    : downloadProgress?.downloaded
                      ? `${(downloadProgress.downloaded / (1024 * 1024)).toFixed(1)} MB`
                      : t("settings.ai.downloading")}
                </span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full bg-foreground transition-all duration-150 ease-out"
                  style={{
                    width: `${Math.min(100, Math.max(downloadProgress?.phase === "installing" ? 100 : 0, downloadProgress?.percentage ?? 0))}%`,
                  }}
                />
              </div>
            </div>
          )}

        </div>

        {statusError && (
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            <strong>{t("settings.ai.errorPrefix")}</strong> {statusError}
          </div>
        )}
      </section>

      {/* SEZIONI AFFIANCATE: SKILL A SINISTRA, SERVER MCP A DESTRA */}
      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
      {/* COLONNA SINISTRA: SKILL GLOBALI DELL'IDE */}
      <section className="flex min-w-0 flex-col gap-3">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-semibold tracking-tight text-foreground">
                {t("settings.ai.globalSkillsTitle")}
              </h2>
              {!skillsLoading && skills.length > 0 && (
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {activeSkillsCount}/{skills.length}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              {t("settings.ai.globalSkillsDesc")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex min-w-[180px] flex-1 items-center">
            <HugeiconsIcon
              icon={Search01Icon}
              size={13}
              strokeWidth={2}
              className="pointer-events-none absolute left-2.5 text-muted-foreground"
            />
            <input
              value={skillQuery}
              onChange={(e) => setSkillQuery(e.target.value)}
              placeholder={t("settings.ai.searchSkillsPlaceholder")}
              className="h-8 w-full rounded-lg border border-border bg-card pr-7 pl-8 text-[12px] text-foreground shadow-xs placeholder:text-muted-foreground outline-none transition-colors focus:border-ring"
            />
            {skillQuery && (
              <button
                type="button"
                onClick={() => setSkillQuery("")}
                className="absolute right-2 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={13} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={importingSkill}
                  className="h-8 cursor-pointer gap-1.5 rounded-lg px-2.5 text-xs"
                >
                  {importingSkill ? (
                    <HugeiconsIcon
                      icon={Loading03Icon}
                      size={13}
                      className="animate-spin"
                    />
                  ) : (
                    <HugeiconsIcon
                      icon={FolderUploadIcon}
                      size={13}
                      strokeWidth={1.75}
                    />
                  )}
                  <span>{t("settings.ai.upload")}</span>
                  <HugeiconsIcon
                    icon={ArrowDown01Icon}
                    size={12}
                    className="opacity-60"
                  />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onClick={() => void handleImportFolder()}>
                  <HugeiconsIcon icon={FolderUploadIcon} size={14} />
                  <span>{t("settings.ai.uploadFolderOption")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => void handleImportArchive()}>
                  <HugeiconsIcon icon={FileUploadIcon} size={14} />
                  <span>{t("settings.ai.uploadArchiveOption")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              size="sm"
              variant="outline"
              onClick={() => setNewFolderDialogOpen(true)}
              className="h-8 cursor-pointer gap-1.5 rounded-lg px-2.5 text-xs"
            >
              <HugeiconsIcon
                icon={Folder01Icon}
                size={13}
                strokeWidth={1.75}
              />
              <span>{t("settings.ai.folder")}</span>
            </Button>

            <Button
              size="sm"
              disabled={creatingSkill}
              onClick={() => void handleDirectCreateSkill()}
              className="h-8 cursor-pointer gap-1 rounded-lg px-2.5 text-xs"
            >
              {creatingSkill ? (
                <HugeiconsIcon
                  icon={Loading03Icon}
                  size={13}
                  className="animate-spin"
                />
              ) : (
                <HugeiconsIcon icon={Add01Icon} size={13} strokeWidth={2} />
              )}
              <span>{t("settings.ai.newSkill")}</span>
            </Button>
          </div>
        </div>

        <div
          data-skill-drop-zone="true"
          className={cn(
            "relative rounded-lg transition-all duration-150",
            isDraggingOver && "ring-2 ring-ring bg-accent/20 p-1",
          )}
        >
          {isDraggingOver && (
            <div className="pointer-events-none absolute inset-0 z-50 flex min-h-[120px] items-center justify-center rounded-lg border-2 border-dashed border-foreground/40 bg-background/85 backdrop-blur-xs">
              <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                <HugeiconsIcon
                  icon={FolderUploadIcon}
                  size={16}
                  className="animate-bounce"
                />
                <span>{t("settings.ai.dropHereHint")}</span>
              </div>
            </div>
          )}

          {skillsLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card p-8 text-xs text-muted-foreground">
              <HugeiconsIcon
                icon={Loading03Icon}
                size={14}
                className="animate-spin"
              />
              <span>{t("settings.ai.loadingSkills")}</span>
            </div>
          ) : skills.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-card p-8 text-center">
              <img
                src="/antigravity/antigravity.svg"
                alt="Antigravity"
                className="size-6 object-contain opacity-80"
              />
              <h4 className="text-xs font-semibold text-foreground">
                {t("settings.ai.noSkillsTitle")}
              </h4>
              <p className="max-w-[340px] text-[11px] text-muted-foreground">
                {t("settings.ai.noSkillsDesc")}
              </p>
              <div className="mt-1 flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={creatingSkill}
                  onClick={() => void handleDirectCreateSkill()}
                  className="h-7 cursor-pointer gap-1 text-xs"
                >
                  {creatingSkill ? (
                    <HugeiconsIcon
                      icon={Loading03Icon}
                      size={13}
                      className="animate-spin"
                    />
                  ) : (
                    <HugeiconsIcon icon={Add01Icon} size={13} />
                  )}
                  {t("settings.ai.createNewSkill")}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={importingSkill}
                  onClick={() => void handleImportFolder()}
                  className="h-7 cursor-pointer gap-1.5 text-xs"
                >
                  <HugeiconsIcon icon={FolderUploadIcon} size={13} />
                  {t("settings.ai.uploadAndCompile")}
                </Button>
              </div>
            </div>
          ) : folders.length === 0 ? (
            <div className="rounded-lg border border-border bg-card px-4 py-8 text-center text-xs text-muted-foreground">
              {t("settings.ai.noSkillsMatch", { query: skillQuery })}
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {folders.map((folder) => {
                const folderSkills = groupedSkills[folder] || [];
                const enabledCount = folderSkills.filter((s) => s.enabled).length;
                const allEnabled =
                  folderSkills.length > 0 && enabledCount === folderSkills.length;
                const isExpanded =
                  isFilteringSkills || Boolean(expandedFolders[folder]);
                const isExt = folderSkills.some((s) =>
                  Boolean(s.extension_id || s.extension_name),
                );
                const isSystemFolder =
                  folder === "Antigravity" || folder === "Built-in";

                return (
                  <div
                    key={folder}
                    data-skill-folder={folder}
                    className="overflow-hidden rounded-lg border border-border bg-card shadow-xs"
                  >
                    {/* INTESTAZIONE CARTELLA */}
                    <div
                      className={cn(
                        "flex items-center justify-between gap-3 bg-muted/35 px-3 py-2",
                        isExpanded && "border-b border-border/60",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => toggleFolderExpand(folder)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left select-none"
                      >
                        <HugeiconsIcon
                          icon={isExpanded ? ArrowDown01Icon : ArrowRight01Icon}
                          size={13}
                          className="shrink-0 text-muted-foreground"
                        />
                        <HugeiconsIcon
                          icon={isExt ? PackageIcon : Folder01Icon}
                          size={14}
                          strokeWidth={1.75}
                          className="shrink-0 text-muted-foreground"
                        />
                        <span className="truncate text-[12px] font-semibold text-foreground">
                          {folder}
                        </span>
                        <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                          {enabledCount}/{folderSkills.length}
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        {!isExt && !isSystemFolder && (
                          <>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  disabled={importingSkill}
                                  className="flex h-6 cursor-pointer items-center gap-1 rounded px-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
                                  title={t("settings.ai.uploadToFolderTitle", { folder })}
                                >
                                  <HugeiconsIcon
                                    icon={FolderUploadIcon}
                                    size={12}
                                  />
                                  <span>{t("settings.ai.upload")}</span>
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-52">
                                <DropdownMenuItem
                                  onClick={() => void handleImportFolder(folder)}
                                >
                                  <HugeiconsIcon
                                    icon={FolderUploadIcon}
                                    size={13}
                                  />
                                  <span>{t("settings.ai.uploadFolderIn", { folder })}</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => void handleImportArchive(folder)}
                                >
                                  <HugeiconsIcon
                                    icon={FileUploadIcon}
                                    size={13}
                                  />
                                  <span>{t("settings.ai.uploadArchiveIn", { folder })}</span>
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>

                            <button
                              type="button"
                              disabled={creatingSkill}
                              onClick={() => void handleDirectCreateSkill(folder)}
                              className="flex h-6 cursor-pointer items-center gap-1 rounded px-1.5 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
                              title={t("settings.ai.addSkillToFolderTitle", { folder })}
                            >
                              <HugeiconsIcon icon={Add01Icon} size={12} />
                              <span>{t("settings.ai.add")}</span>
                            </button>

                            {folder !== "Generali" && (
                              <button
                                type="button"
                                onClick={() => handleOpenRenameFolder(folder)}
                                className="flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                                title={t("settings.ai.renameFolderTitle")}
                              >
                                <HugeiconsIcon icon={Edit02Icon} size={12} />
                              </button>
                            )}
                          </>
                        )}

                        <div
                          className={cn(
                            "flex items-center",
                            !isExt &&
                              !isSystemFolder &&
                              "ml-1 border-l border-border/60 pl-2",
                          )}
                        >
                          <Switch
                            checked={allEnabled}
                            onCheckedChange={() =>
                              void handleToggleFolder(folder)
                            }
                            title={
                              allEnabled
                                ? t("settings.ai.disableAllInFolder", { folder })
                                : t("settings.ai.enableAllInFolder", { folder })
                            }
                          />
                        </div>
                      </div>
                    </div>

                    {/* RIGHE SKILL SENZA DOPPI BORDI */}
                    {isExpanded && (
                      <div className="divide-y divide-border/50">
                        {folderSkills.map((skill) => {
                          const isProtectedSkill =
                            skill.is_default || isSystemFolder;
                          return (
                            <div
                              key={skill.name}
                              className={cn(
                                "flex items-center justify-between gap-4 px-3.5 py-2.5 transition-colors hover:bg-foreground/[0.025]",
                                !skill.enabled && "opacity-60",
                              )}
                            >
                              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="truncate font-mono text-[12px] font-medium text-foreground">
                                    {skill.name}
                                  </span>
                                  {skill.is_default && (
                                    <span className="shrink-0 text-[10.5px] text-muted-foreground/80">
                                      {t("settings.ai.systemBadge")}
                                    </span>
                                  )}
                                </div>
                                <p
                                  className="truncate text-[11px] text-muted-foreground"
                                  title={
                                    skill.description ||
                                    t("settings.ai.noDescription")
                                  }
                                >
                                  {skill.description ||
                                    t("settings.ai.noDescription")}
                                </p>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenSkillWorkspace(skill)}
                                  className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-border/70 bg-background/60 px-2 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                                  title={t("settings.ai.openSkillWorkspaceTitle")}
                                >
                                  <HugeiconsIcon
                                    icon={SourceCodeIcon}
                                    size={12}
                                    strokeWidth={1.75}
                                  />
                                  <span>
                                    {isProtectedSkill
                                      ? t("settings.ai.explore")
                                      : t("settings.ai.edit")}
                                  </span>
                                </button>

                                {!skill.extension_id && !isProtectedSkill && (
                                  <button
                                    type="button"
                                    onClick={() => setSkillToDelete(skill)}
                                    className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
                                    title={t("settings.ai.deleteSkillTitle")}
                                  >
                                    <HugeiconsIcon
                                      icon={Delete02Icon}
                                      size={13}
                                    />
                                  </button>
                                )}

                                <div className="pl-1">
                                  <Switch
                                    checked={skill.enabled}
                                    onCheckedChange={() =>
                                      void handleToggleSkill(skill)
                                    }
                                    title={
                                      skill.enabled
                                        ? t("settings.ai.disableSkillTitle")
                                        : t("settings.ai.enableSkillTitle")
                                    }
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* COLONNA DESTRA: SERVER MCP (MODEL CONTEXT PROTOCOL) */}
      <section className="flex min-w-0 flex-col gap-3">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-semibold tracking-tight text-foreground">
                {t("settings.ai.mcpSectionTitle")}
              </h2>
              {!mcpLoading && mcpServers.length > 0 && (
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {mcpServers.filter((s) => s.enabled).length}/
                  {mcpServers.length}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              {t("settings.ai.mcpSectionDesc")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex min-w-0 flex-1 items-center">
            <HugeiconsIcon
              icon={Search01Icon}
              size={13}
              strokeWidth={2}
              className="pointer-events-none absolute left-2.5 text-muted-foreground"
            />
            <input
              value={mcpQuery}
              onChange={(e) => setMcpQuery(e.target.value)}
              placeholder={t("settings.ai.searchMcpPlaceholder")}
              className="h-8 w-full rounded-lg border border-border bg-card pr-7 pl-8 text-[12px] text-foreground shadow-xs placeholder:text-muted-foreground outline-none transition-colors focus:border-ring"
            />
            {mcpQuery && (
              <button
                type="button"
                onClick={() => setMcpQuery("")}
                className="absolute right-2 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={13} />
              </button>
            )}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadMcpServers()}
            disabled={mcpLoading}
            className="h-8 shrink-0 cursor-pointer gap-1.5 rounded-lg px-2.5 text-xs"
          >
            <HugeiconsIcon
              icon={Refresh01Icon}
              size={12}
              className={mcpLoading ? "animate-spin" : ""}
            />
            <span>{t("settings.ai.reload")}</span>
          </Button>
        </div>

        {mcpLoading ? (
          <div className="flex items-center justify-center gap-2 rounded-lg border border-border bg-card p-8 text-xs text-muted-foreground">
            <HugeiconsIcon
              icon={Loading03Icon}
              size={14}
              className="animate-spin"
            />
            <span>{t("settings.ai.loadingMcp")}</span>
          </div>
        ) : mcpServers.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card p-8 text-center">
            <HugeiconsIcon
              icon={ServerStack03Icon}
              size={20}
              className="mb-2 text-muted-foreground"
            />
            <p className="text-xs font-medium text-foreground">
              {t("settings.ai.noMcpTitle")}
            </p>
            <p className="mt-1 max-w-sm text-[11px] text-muted-foreground">
              {t("settings.ai.noMcpDesc")}
            </p>
          </div>
        ) : mcpFolders.length === 0 ? (
          <div className="rounded-lg border border-border bg-card px-4 py-8 text-center text-xs text-muted-foreground">
            {t("settings.ai.noMcpMatch", { query: mcpQuery })}
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {mcpFolders.map((folder) => {
              const folderServers = groupedMcp[folder] || [];
              const enabledCount = folderServers.filter((s) => s.enabled).length;
              const allEnabled =
                folderServers.length > 0 &&
                enabledCount === folderServers.length;
              const isExpanded =
                isFilteringMcp || Boolean(expandedMcpFolders[folder]);
              const isExt = folderServers.some(
                (s) =>
                  s.source === "extension" ||
                  Boolean(
                    s.is_extension_provided ||
                      s.extension_id ||
                      s.extension_name,
                  ),
              );
              const isWorkspace = folderServers.some(
                (s) => s.source === "workspace",
              );
              const isPlugin = folderServers.some(
                (s) => s.source === "antigravity-plugin",
              );

              return (
                <div
                  key={folder}
                  className="overflow-hidden rounded-lg border border-border bg-card shadow-xs"
                >
                  <div
                    className={cn(
                      "flex items-center justify-between gap-3 bg-muted/35 px-3 py-2",
                      isExpanded && "border-b border-border/60",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleMcpFolderExpand(folder)}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left select-none"
                    >
                      <HugeiconsIcon
                        icon={isExpanded ? ArrowDown01Icon : ArrowRight01Icon}
                        size={13}
                        className="shrink-0 text-muted-foreground"
                      />
                      <HugeiconsIcon
                        icon={
                          isExt || isPlugin
                            ? PackageIcon
                            : isWorkspace
                              ? Folder01Icon
                              : ServerStack03Icon
                        }
                        size={14}
                        strokeWidth={1.75}
                        className="shrink-0 text-muted-foreground"
                      />
                      <span className="truncate text-[12px] font-semibold text-foreground">
                        {folder}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                        {enabledCount}/{folderServers.length}
                      </span>
                    </button>

                    <div className="flex shrink-0 items-center">
                      <Switch
                        checked={allEnabled}
                        onCheckedChange={() =>
                          void handleToggleMcpFolder(folder)
                        }
                        title={
                          allEnabled
                            ? t("settings.ai.disableAllServersIn", { folder })
                            : t("settings.ai.enableAllServersIn", { folder })
                        }
                      />
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="divide-y divide-border/50">
                      {folderServers.map((server) => (
                        <div
                          key={`${server.source}::${server.source_path}::${server.name}`}
                          className={cn(
                            "flex items-center justify-between gap-4 px-3.5 py-2.5 transition-colors hover:bg-foreground/[0.025]",
                            !server.enabled && "opacity-60",
                          )}
                        >
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate font-mono text-[12px] font-medium text-foreground">
                                {server.name}
                              </span>
                              <span className="shrink-0 rounded border border-border/60 bg-background/60 px-1.5 py-0.5 font-mono text-[9.5px] uppercase text-muted-foreground">
                                {server.transport}
                              </span>
                            </div>

                            <div className="truncate font-mono text-[11px] text-muted-foreground">
                              {server.transport === "sse" ||
                              server.transport === "http"
                                ? server.url || t("settings.ai.noUrlSpecified")
                                : `${server.command} ${server.args.join(" ")}`}
                            </div>

                            {server.source_path && (
                              <span
                                className="truncate font-mono text-[10px] text-muted-foreground/70"
                                title={
                                  server.source_paths?.join("\n") ||
                                  server.source_path
                                }
                              >
                                {server.source_path.replace(
                                  /^.*?([\\/]\.gemini[\\/])/,
                                  "~$1",
                                )}
                                {server.source_paths &&
                                server.source_paths.length > 1
                                  ? ` (+${server.source_paths.length - 1})`
                                  : ""}
                              </span>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {!server.is_extension_provided &&
                              server.source !== "antigravity-plugin" && (
                                <button
                                  type="button"
                                  onClick={() => setServerToDelete(server)}
                                  className="flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
                                  title={t("settings.ai.deleteMcpTitle")}
                                >
                                  <HugeiconsIcon
                                    icon={Delete02Icon}
                                    size={13}
                                  />
                                </button>
                              )}

                            <div className="pl-1">
                              <Switch
                                checked={server.enabled}
                                onCheckedChange={() =>
                                  void handleToggleMcpServer(server)
                                }
                                title={
                                  server.enabled
                                    ? t("settings.ai.disableMcpTitle")
                                    : t("settings.ai.enableMcpTitle")
                                }
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
      </div>

      {/* DIALOG NUOVA CARTELLA */}
      <Dialog open={newFolderDialogOpen} onOpenChange={setNewFolderDialogOpen}>
        <DialogContent className="max-w-[420px] p-5 select-text">
          <DialogHeader className="border-b border-border/40 pb-2">
            <DialogTitle className="flex items-center gap-2 text-sm font-semibold">
              <HugeiconsIcon
                icon={Folder01Icon}
                size={16}
                className="text-primary"
              />
              {t("settings.ai.newFolderDialogTitle")}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {t("settings.ai.newFolderDialogDesc")}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1.5 py-3">
            <label className="text-xs font-medium text-foreground">
              {t("settings.ai.folderNameLabel")} <span className="text-destructive">*</span>
            </label>
            <Input
              value={createFolderName}
              onChange={(e) => setCreateFolderName(e.target.value)}
              placeholder={t("settings.ai.folderNamePlaceholder")}
              className="h-8 text-xs"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") handleConfirmNewFolder();
              }}
            />
          </div>

          <DialogFooter className="gap-2 border-t border-border/40 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setNewFolderDialogOpen(false)}
              className="h-8 text-xs"
            >
              {t("settings.ai.cancel")}
            </Button>
            <Button
              size="sm"
              onClick={handleConfirmNewFolder}
              disabled={!createFolderName.trim()}
              className="h-8 gap-1.5 text-xs"
            >
              {t("settings.ai.createFolder")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG RINOMINA CARTELLA */}
      <Dialog open={renameDialogOpen} onOpenChange={setRenameDialogOpen}>
        <DialogContent className="max-w-[420px] p-5 select-text">
          <DialogHeader className="border-b border-border/40 pb-2">
            <DialogTitle className="flex items-center gap-2 text-sm font-semibold">
              <HugeiconsIcon
                icon={Edit02Icon}
                size={16}
                className="text-primary"
              />
              {t("settings.ai.renameFolderDialogTitle")}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {t("settings.ai.renameFolderDialogDesc", { folder: folderToRename })}
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1.5 py-3">
            <label className="text-xs font-medium text-foreground">
              {t("settings.ai.newNameLabel")} <span className="text-destructive">*</span>
            </label>
            <Input
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              className="h-8 text-xs"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") void handleRenameFolder();
              }}
            />
          </div>

          <DialogFooter className="gap-2 border-t border-border/40 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRenameDialogOpen(false)}
              disabled={renamingFolder}
              className="h-8 text-xs"
            >
              {t("settings.ai.cancel")}
            </Button>
            <Button
              size="sm"
              onClick={() => void handleRenameFolder()}
              disabled={renamingFolder || !newFolderName.trim()}
              className="h-8 gap-1.5 text-xs"
            >
              {renamingFolder && (
                <HugeiconsIcon
                  icon={Loading03Icon}
                  size={13}
                  className="animate-spin"
                />
              )}
              {t("settings.ai.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ALERT DIALOG ELIMINAZIONE SKILL */}
      <AlertDialog
        open={Boolean(skillToDelete)}
        onOpenChange={(open) => !open && setSkillToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-sm font-semibold">
              {t("settings.ai.deleteSkillDialogTitle", { name: skillToDelete?.name ?? "" })}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground">
              {t("settings.ai.deleteSkillDialogDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel disabled={deleting} className="h-8 text-xs">
              {t("settings.ai.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={handleDeleteConfirm}
              className="h-8 bg-destructive text-xs text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? t("settings.ai.deleting") : t("settings.ai.deletePermanently")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ALERT DIALOG ELIMINAZIONE SERVER MCP */}
      <AlertDialog
        open={Boolean(serverToDelete)}
        onOpenChange={(open) => !open && setServerToDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-sm font-semibold">
              {t("settings.ai.deleteMcpDialogTitle", { name: serverToDelete?.name ?? "" })}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground">
              {t("settings.ai.deleteMcpDialogDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel
              disabled={deletingServer}
              className="h-8 text-xs"
            >
              {t("settings.ai.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deletingServer}
              onClick={handleDeleteMcpServerConfirm}
              className="h-8 bg-destructive text-xs text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingServer ? t("settings.ai.removing") : t("settings.ai.removeServer")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
