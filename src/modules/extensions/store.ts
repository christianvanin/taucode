// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { toast } from "sonner";
import type { AwesomeExtensionEntry, ExtensionInfo } from "./types";

export const DEFAULT_AWESOME_REGISTRY_URL =
  "https://raw.githubusercontent.com/christianvanin/taucode/main/awesome-extensions.json";

export interface ExtensionUpdateInfo {
  latestVersion: string;
  repoUrl: string;
}

export interface GithubRepoMeta {
  stars?: number | null;
  latestVersion?: string | null;
}

export function isVersionNewer(remote: string | undefined | null, local: string | undefined | null): boolean {
  if (!remote || !local) return false;
  const parse = (v: string) =>
    v
      .trim()
      .replace(/^v/i, "")
      .split(".")
      .map((n) => parseInt(n, 10) || 0);
  const r = parse(remote);
  const l = parse(local);
  const len = Math.max(r.length, l.length);
  for (let i = 0; i < len; i++) {
    const rv = r[i] ?? 0;
    const lv = l[i] ?? 0;
    if (rv > lv) return true;
    if (rv < lv) return false;
  }
  return false;
}

export function formatStarCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k`;
  }
  return String(count);
}

function parseAwesomePayload(raw: unknown): AwesomeExtensionEntry[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { extensions?: unknown }).extensions)
      ? (raw as { extensions: unknown[] }).extensions
      : [];

  return list.filter(
    (item): item is AwesomeExtensionEntry =>
      Boolean(item) &&
      typeof item === "object" &&
      typeof (item as AwesomeExtensionEntry).id === "string" &&
      typeof (item as AwesomeExtensionEntry).name === "string" &&
      typeof (item as AwesomeExtensionEntry).repoUrl === "string",
  );
}

function computeAvailableUpdates(
  installed: ExtensionInfo[],
  awesome: AwesomeExtensionEntry[],
  repoMeta: Record<string, GithubRepoMeta>,
): Record<string, ExtensionUpdateInfo> {
  const updates: Record<string, ExtensionUpdateInfo> = {};
  const awesomeById = new Map(awesome.map((a) => [a.id, a]));
  for (const ext of installed) {
    const remote = awesomeById.get(ext.id);
    const repoUrl = remote?.repoUrl || ext.homepage || "";
    const githubLatest = repoUrl ? repoMeta[repoUrl]?.latestVersion : undefined;
    if (repoUrl && githubLatest && isVersionNewer(githubLatest, ext.version)) {
      updates[ext.id] = {
        latestVersion: githubLatest,
        repoUrl,
      };
    }
  }
  return updates;
}

interface ExtensionsState {
  extensions: ExtensionInfo[];
  isLoading: boolean;
  error: string | null;
  searchQuery: string;
  filter: "all" | "enabled" | "disabled" | "awesome";

  awesomeExtensions: AwesomeExtensionEntry[];
  awesomeLoading: boolean;
  awesomeError: string | null;
  awesomeLastFetched: number | null;
  repoStars: Record<string, number>;
  repoVersions: Record<string, string>;
  repoMeta: Record<string, GithubRepoMeta>;
  availableUpdates: Record<string, ExtensionUpdateInfo>;
  updatingId: string | null;

  setSearchQuery: (query: string) => void;
  setFilter: (filter: "all" | "enabled" | "disabled" | "awesome") => void;
  loadExtensions: () => Promise<void>;
  fetchAwesomeExtensions: (force?: boolean, notifyUpdates?: boolean) => Promise<void>;
  fetchRepoMeta: (urls: string[], notifyUpdates?: boolean) => Promise<void>;
  updateExtension: (id: string) => Promise<void>;
  toggleExtension: (id: string, enabled: boolean) => Promise<void>;
  uninstallExtension: (id: string) => Promise<void>;
  installZip: (zipPath: string) => Promise<ExtensionInfo>;
  installGit: (repoUrl: string) => Promise<ExtensionInfo>;
  initWatcher: () => () => void;
}

export const useExtensionsStore = create<ExtensionsState>((set, get) => ({
  extensions: [],
  isLoading: true,
  error: null,
  searchQuery: "",
  filter: "all",

  awesomeExtensions: [],
  awesomeLoading: false,
  awesomeError: null,
  awesomeLastFetched: null,
  repoStars: {},
  repoVersions: {},
  repoMeta: {},
  availableUpdates: {},
  updatingId: null,

  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setFilter: (filter) => set({ filter }),

  loadExtensions: async () => {
    set({ isLoading: true, error: null });
    try {
      const exts = await invoke<ExtensionInfo[]>("list_extensions");
      const updates = computeAvailableUpdates(exts, get().awesomeExtensions, get().repoMeta);
      set({ extensions: exts, availableUpdates: updates, isLoading: false });
    } catch (err) {
      set({ error: String(err), isLoading: false });
    }
  },

  fetchRepoMeta: async (urls: string[], notifyUpdates = false) => {
    const clean = Array.from(new Set(urls.filter((u) => Boolean(u && u.includes("github.com/")))));
    if (clean.length === 0) return;
    try {
      const fetched = await invoke<Record<string, GithubRepoMeta>>("fetch_github_repo_meta", {
        repoUrls: clean,
      });
      const mergedMeta = { ...get().repoMeta, ...fetched };
      const mergedStars: Record<string, number> = { ...get().repoStars };
      const mergedVersions: Record<string, string> = { ...get().repoVersions };

      for (const [url, meta] of Object.entries(fetched)) {
        if (typeof meta.stars === "number") mergedStars[url] = meta.stars;
        if (meta.latestVersion) mergedVersions[url] = meta.latestVersion;
      }

      const updates = computeAvailableUpdates(get().extensions, get().awesomeExtensions, mergedMeta);
      set({
        repoMeta: mergedMeta,
        repoStars: mergedStars,
        repoVersions: mergedVersions,
        availableUpdates: updates,
      });

      if (notifyUpdates) {
        const updateIds = Object.keys(updates);
        if (updateIds.length > 0) {
          toast.info(
            updateIds.length === 1
              ? `Aggiornamento estensione disponibile (v${updates[updateIds[0]].latestVersion})`
              : `${updateIds.length} aggiornamenti estensioni disponibili`,
            {
              id: "taucode-ext-updates-available",
              position: "bottom-center",
              description: "Apri Settings → Extensions per aggiornare.",
              duration: 8000,
            },
          );
        }
      }
    } catch {
      // ignore GitHub rate limit / offline errors silently
    }
  },

  fetchAwesomeExtensions: async (force = false, notifyUpdates = false) => {
    const { awesomeLoading, awesomeLastFetched } = get();
    if (awesomeLoading) return;
    if (!force && awesomeLastFetched !== null) return;

    set({ awesomeLoading: true, awesomeError: null });
    try {
      const data = await invoke<unknown>("fetch_awesome_extensions", {
        url: DEFAULT_AWESOME_REGISTRY_URL,
      });
      const parsed = parseAwesomePayload(data);
      const installed = get().extensions;
      set({
        awesomeExtensions: parsed,
        awesomeLoading: false,
        awesomeError: null,
        awesomeLastFetched: Date.now(),
      });

      const urlsToFetch = [
        ...parsed.map((p) => p.repoUrl),
        ...installed.map((e) => e.homepage || "").filter(Boolean),
      ];
      await get().fetchRepoMeta(urlsToFetch, notifyUpdates);
    } catch (err) {
      set({
        awesomeLoading: false,
        awesomeError: String(err),
      });
    }
  },

  updateExtension: async (id: string) => {
    const updateInfo = get().availableUpdates[id];
    if (!updateInfo) return;
    set({ updatingId: id });
    try {
      await invoke<ExtensionInfo>("install_extension_git", { repoUrl: updateInfo.repoUrl });
      await get().loadExtensions();
      toast.success(`Estensione aggiornata alla v${updateInfo.latestVersion}`);
    } catch (err) {
      toast.error(`Errore aggiornamento estensione: ${String(err)}`);
    } finally {
      set({ updatingId: null });
    }
  },

  toggleExtension: async (id: string, enabled: boolean) => {
    set((state) => ({
      extensions: state.extensions.map((ext) =>
        ext.id === id ? { ...ext, enabled } : ext
      ),
    }));

    try {
      const updated = await invoke<ExtensionInfo[]>("toggle_extension", {
        extId: id,
        enabled,
      });
      set({ extensions: updated });
    } catch (err) {
      await get().loadExtensions();
      throw err;
    }
  },

  uninstallExtension: async (id: string) => {
    set((state) => ({
      extensions: state.extensions.filter((ext) => ext.id !== id),
    }));
    try {
      await invoke("uninstall_extension", { extId: id });
    } catch (err) {
      await get().loadExtensions();
      throw err;
    }
  },

  installZip: async (zipPath: string) => {
    const ext = await invoke<ExtensionInfo>("install_extension_zip", { zipPath });
    await get().loadExtensions();
    return ext;
  },

  installGit: async (repoUrl: string) => {
    const ext = await invoke<ExtensionInfo>("install_extension_git", { repoUrl });
    await get().loadExtensions();
    return ext;
  },

  initWatcher: () => {
    let unlisten: (() => void) | undefined;
    listen("terax:extensions-updated", () => {
      void get().loadExtensions();
    }).then((fn) => {
      unlisten = fn;
    });

    void get()
      .loadExtensions()
      .then(() => get().fetchAwesomeExtensions(false, true));

    return () => {
      unlisten?.();
    };
  },
}));
