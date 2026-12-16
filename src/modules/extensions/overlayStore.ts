// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import { create } from "zustand";

export function overlayKey(extensionId: string, overlayId: string): string {
  return `${extensionId}:${overlayId}`;
}

export interface ExtensionContextActionPayload {
  commandId: string;
  action: string;
  context?: {
    filePath?: string;
    isDir?: boolean;
    workspaceRoot?: string | null;
    params?: Record<string, unknown>;
  };
}

interface ExtensionOverlayState {
  /** Explicit visibility overrides keyed by `${extensionId}:${overlayId}`. */
  visibleMap: Record<string, boolean>;
  /** Pending context action payload to deliver once an overlay finishes initializing. */
  pendingContextByOverlay: Record<string, ExtensionContextActionPayload>;
  /** Background overlays currently reporting active visual rendering, keyed by `${extensionId}:${overlayId}`. */
  activeBackgrounds: Record<string, boolean>;
  /** CSS variables contributed per extensionId. */
  cssVarsByExtension: Record<string, Record<string, string>>;

  isOverlayVisible: (
    extensionId: string,
    overlayId: string,
    defaultVisible: boolean,
  ) => boolean;
  setOverlayVisible: (
    extensionId: string,
    overlayId: string,
    visible: boolean,
  ) => void;
  setOverlayContext: (
    extensionId: string,
    overlayId: string,
    payload: ExtensionContextActionPayload,
  ) => void;
  consumeOverlayContext: (
    extensionId: string,
    overlayId: string,
  ) => ExtensionContextActionPayload | null;
  toggleOverlay: (
    extensionId: string,
    overlayId: string,
    defaultVisible: boolean,
  ) => void;
  setBackgroundActive: (
    extensionId: string,
    overlayId: string,
    active: boolean,
  ) => void;
  setExtensionCssVars: (
    extensionId: string,
    vars: Record<string, string>,
  ) => void;
  clearExtensionCssVars: (extensionId: string) => void;
  pruneDisabledExtensions: (enabledIds: Set<string>) => void;
}

function applyCssVarsToDocument(
  prev: Record<string, Record<string, string>>,
  next: Record<string, Record<string, string>>,
) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const prevKeys = new Set<string>();
  for (const map of Object.values(prev)) {
    for (const k of Object.keys(map)) prevKeys.add(k);
  }
  const merged: Record<string, string> = {};
  for (const map of Object.values(next)) {
    for (const [k, v] of Object.entries(map)) {
      if (k.startsWith("--") && typeof v === "string") {
        merged[k] = v;
      }
    }
  }
  for (const k of prevKeys) {
    if (!(k in merged)) {
      root.style.removeProperty(k);
    }
  }
  for (const [k, v] of Object.entries(merged)) {
    root.style.setProperty(k, v);
  }
  window.dispatchEvent(new CustomEvent("taucode:theme-vars-changed"));
}

export const useExtensionOverlayStore = create<ExtensionOverlayState>(
  (set, get) => ({
    visibleMap: {},
    pendingContextByOverlay: {},
    activeBackgrounds: {},
    cssVarsByExtension: {},

    isOverlayVisible: (extensionId, overlayId, defaultVisible) => {
      const k = overlayKey(extensionId, overlayId);
      const v = get().visibleMap[k];
      return v !== undefined ? v : defaultVisible;
    },

    setOverlayVisible: (extensionId, overlayId, visible) => {
      const k = overlayKey(extensionId, overlayId);
      set((state) => ({
        visibleMap: { ...state.visibleMap, [k]: visible },
      }));
    },

    setOverlayContext: (extensionId, overlayId, payload) => {
      const k = overlayKey(extensionId, overlayId);
      set((state) => ({
        pendingContextByOverlay: {
          ...state.pendingContextByOverlay,
          [k]: payload,
        },
      }));
    },

    consumeOverlayContext: (extensionId, overlayId) => {
      const k = overlayKey(extensionId, overlayId);
      const pending = get().pendingContextByOverlay[k] ?? null;
      if (pending) {
        set((state) => {
          const next = { ...state.pendingContextByOverlay };
          delete next[k];
          return { pendingContextByOverlay: next };
        });
      }
      return pending;
    },

    toggleOverlay: (extensionId, overlayId, defaultVisible) => {
      const curr = get().isOverlayVisible(extensionId, overlayId, defaultVisible);
      get().setOverlayVisible(extensionId, overlayId, !curr);
    },

    setBackgroundActive: (extensionId, overlayId, active) => {
      const k = overlayKey(extensionId, overlayId);
      set((state) => {
        if (Boolean(state.activeBackgrounds[k]) === active) return state;
        const next = { ...state.activeBackgrounds };
        if (active) next[k] = true;
        else delete next[k];
        return { activeBackgrounds: next };
      });
    },

    setExtensionCssVars: (extensionId, vars) => {
      const prev = get().cssVarsByExtension;
      const sanitized: Record<string, string> = {};
      for (const [k, v] of Object.entries(vars)) {
        if (k.startsWith("--") && typeof v === "string") {
          sanitized[k] = v;
        }
      }
      const next = { ...prev, [extensionId]: sanitized };
      applyCssVarsToDocument(prev, next);
      set({ cssVarsByExtension: next });
    },

    clearExtensionCssVars: (extensionId) => {
      const prev = get().cssVarsByExtension;
      if (!(extensionId in prev)) return;
      const next = { ...prev };
      delete next[extensionId];
      applyCssVarsToDocument(prev, next);
      set({ cssVarsByExtension: next });
    },

    pruneDisabledExtensions: (enabledIds) => {
      const state = get();
      let bgChanged = false;
      const nextBg = { ...state.activeBackgrounds };
      for (const k of Object.keys(nextBg)) {
        const extId = k.split(":")[0];
        if (!enabledIds.has(extId)) {
          delete nextBg[k];
          bgChanged = true;
        }
      }

      let cssChanged = false;
      const nextCss = { ...state.cssVarsByExtension };
      for (const extId of Object.keys(nextCss)) {
        if (!enabledIds.has(extId)) {
          delete nextCss[extId];
          cssChanged = true;
        }
      }

      if (cssChanged) {
        applyCssVarsToDocument(state.cssVarsByExtension, nextCss);
      }
      if (bgChanged || cssChanged) {
        set({
          activeBackgrounds: bgChanged ? nextBg : state.activeBackgrounds,
          cssVarsByExtension: cssChanged ? nextCss : state.cssVarsByExtension,
        });
      }
    },
  }),
);

export const useOverlayStore = useExtensionOverlayStore;

export function hasActiveExtensionBackground(
  state: ExtensionOverlayState = useExtensionOverlayStore.getState(),
): boolean {
  return Object.keys(state.activeBackgrounds).length > 0;
}

type ExtensionMessageListener = (msg: {
  extensionId: string;
  fromId: string;
  data: unknown;
}) => void;

const messageListeners = new Set<ExtensionMessageListener>();

export function emitExtensionMessage(
  extensionId: string,
  fromId: string,
  data: unknown,
): void {
  for (const fn of messageListeners) {
    fn({ extensionId, fromId, data });
  }
}

export function subscribeExtensionMessage(
  fn: ExtensionMessageListener,
): () => void {
  messageListeners.add(fn);
  return () => {
    messageListeners.delete(fn);
  };
}
