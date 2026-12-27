// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import { useEffect, useMemo, useRef } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useTheme } from "@/modules/theme";
import { useTranslation } from "@/modules/i18n";
import { setTheme, type ThemePref } from "@/modules/settings/store";
import { useExtensionsStore } from "../store";
import { ExtensionRegistry } from "../ExtensionRegistry";
import {
  emitExtensionMessage,
  subscribeExtensionMessage,
  useExtensionOverlayStore,
  hasActiveExtensionBackground,
  type ExtensionContextActionPayload,
} from "../overlayStore";
import {
  approveExtensionWriteDir,
  handleExtensionBridgeMessage,
} from "../extensionBridge";
import type { ExtensionInfo, ExtensionOverlayContribution } from "../types";

interface ExtensionOverlayHostProps {
  workspaceRoot?: string | null;
  layer?: "background" | "foreground" | "all";
}

function buildOverlaySrc(
  extension: ExtensionInfo,
  overlay: ExtensionOverlayContribution,
  resolvedMode: "light" | "dark",
): string {
  const cleanEntry = overlay.entry.replace(/^[\\/]/, "");
  let base: string;
  if (cleanEntry.startsWith("http://") || cleanEntry.startsWith("https://")) {
    base = cleanEntry;
  } else {
    const raw = convertFileSrc(
      `${extension.dir_path}/${cleanEntry}`.replace(/\\/g, "/"),
    );
    base = raw.replace(/%2F/gi, "/").replace(/%5C/gi, "/");
  }
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}theme=${resolvedMode}&extensionId=${encodeURIComponent(extension.id)}&overlayId=${encodeURIComponent(overlay.id)}&placement=${encodeURIComponent(overlay.placement)}`;
}

function matchesShortcut(e: KeyboardEvent, shortcut: string): boolean {
  const parts = shortcut
    .toLowerCase()
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return false;
  const needCtrl = parts.includes("ctrl") || parts.includes("control");
  const needMeta = parts.includes("cmd") || parts.includes("meta");
  const needAlt = parts.includes("alt") || parts.includes("option");
  const needShift = parts.includes("shift");
  const keyPart = parts.find(
    (p) => !["ctrl", "control", "cmd", "meta", "alt", "option", "shift"].includes(p),
  );
  if (!keyPart) return false;

  const ctrlOrMeta = needCtrl || needMeta;
  const hasCtrlOrMeta = needCtrl ? e.ctrlKey : needMeta ? e.metaKey : false;
  if (ctrlOrMeta && !hasCtrlOrMeta && !(e.ctrlKey || e.metaKey)) return false;
  if (!needCtrl && !needMeta && (e.ctrlKey || e.metaKey)) return false;
  if (needAlt !== e.altKey) return false;
  if (needShift !== e.shiftKey) return false;
  return e.key.toLowerCase() === keyPart;
}

export function ExtensionOverlayHost({
  workspaceRoot = null,
  layer = "all",
}: ExtensionOverlayHostProps) {
  const extensions = useExtensionsStore((s) => s.extensions);
  const { resolvedMode } = useTheme();
  const { language } = useTranslation();
  const visibleMap = useExtensionOverlayStore((s) => s.visibleMap);
  const activeBackgrounds = useExtensionOverlayStore((s) => s.activeBackgrounds);
  const setOverlayVisible = useExtensionOverlayStore((s) => s.setOverlayVisible);
  const toggleOverlay = useExtensionOverlayStore((s) => s.toggleOverlay);
  const setBackgroundActive = useExtensionOverlayStore(
    (s) => s.setBackgroundActive,
  );
  const setExtensionCssVars = useExtensionOverlayStore(
    (s) => s.setExtensionCssVars,
  );
  const clearExtensionCssVars = useExtensionOverlayStore(
    (s) => s.clearExtensionCssVars,
  );
  const pruneDisabledExtensions = useExtensionOverlayStore(
    (s) => s.pruneDisabledExtensions,
  );

  const iframeRefs = useRef<Map<string, HTMLIFrameElement>>(new Map());

  const overlays = useMemo(() => {
    const all = ExtensionRegistry.getActiveOverlays(extensions);
    if (layer === "background") {
      return all.filter((o) => o.overlay.placement === "background");
    }
    if (layer === "foreground") {
      return all.filter((o) => o.overlay.placement !== "background");
    }
    return all;
  }, [extensions, layer]);

  const allOverlays = useMemo(
    () => ExtensionRegistry.getActiveOverlays(extensions),
    [extensions],
  );

  // Prune state/CSS vars when extensions are disabled or uninstalled
  useEffect(() => {
    if (layer === "foreground") return;
    const enabledIds = new Set(
      extensions.filter((e) => e.enabled).map((e) => e.id),
    );
    pruneDisabledExtensions(enabledIds);
  }, [extensions, pruneDisabledExtensions, layer]);

  // Toggle document attribute when any extension background overlay is active
  const hasBg = Object.keys(activeBackgrounds).length > 0;
  useEffect(() => {
    if (layer === "foreground") return;
    if (hasBg) {
      document.documentElement.dataset.extBgActive = "true";
    } else {
      delete document.documentElement.dataset.extBgActive;
    }
    return () => {
      delete document.documentElement.dataset.extBgActive;
    };
  }, [hasBg, layer]);

  // Push live layout geometry (header height & main workspace bounds) to mounted overlays
  useEffect(() => {
    if (layer === "foreground") return;
    const sendLayout = () => {
      const mainEl = document.querySelector("main");
      const mainRect = mainEl?.getBoundingClientRect();
      const workspacePanel =
        document.querySelector('[data-panel-id="workspace"]') ??
        document.querySelector('[data-terminal-tab]') ??
        mainEl;
      const contentBox = workspacePanel?.getBoundingClientRect() ?? mainRect;
      const layout = {
        width: window.innerWidth,
        height: window.innerHeight,
        headerHeight: mainRect ? Math.round(mainRect.top) : 38,
        contentRect: contentBox
          ? {
              left: Math.round(contentBox.left),
              top: Math.round(contentBox.top),
              right: Math.round(contentBox.right),
              bottom: Math.round(contentBox.bottom),
            }
          : null,
      };
      for (const iframe of iframeRefs.current.values()) {
        iframe.contentWindow?.postMessage(
          { type: "taucode:layoutChanged", payload: layout },
          "*",
        );
      }
    };

    const ro = new ResizeObserver(sendLayout);
    if (document.body) ro.observe(document.body);
    const mainEl = document.querySelector("main");
    if (mainEl) ro.observe(mainEl);
    window.addEventListener("resize", sendLayout);
    const timer = window.setInterval(sendLayout, 1000);
    sendLayout();

    return () => {
      ro.disconnect();
      window.removeEventListener("resize", sendLayout);
      window.clearInterval(timer);
    };
  }, [layer, overlays.length]);

  // Push theme updates to all mounted overlay iframes
  useEffect(() => {
    for (const iframe of iframeRefs.current.values()) {
      iframe.contentWindow?.postMessage(
        { type: "taucode:themeChanged", payload: { theme: resolvedMode } },
        "*",
      );
    }
  }, [resolvedMode]);

  // Push language updates to all mounted overlay iframes
  useEffect(() => {
    for (const iframe of iframeRefs.current.values()) {
      iframe.contentWindow?.postMessage(
        { type: "taucode:languageChanged", payload: { language } },
        "*",
      );
    }
  }, [language]);

  // Handle global keyboard shortcuts declared by overlays
  useEffect(() => {
    if (layer === "foreground") return;
    const withShortcut = allOverlays.filter((o) => Boolean(o.overlay.shortcut));
    if (withShortcut.length === 0) return;

    const onKeyDown = (e: KeyboardEvent) => {
      for (const { extension, overlay } of withShortcut) {
        if (overlay.shortcut && matchesShortcut(e, overlay.shortcut)) {
          e.preventDefault();
          const defVis =
            overlay.defaultVisible ?? overlay.placement === "background";
          toggleOverlay(extension.id, overlay.id, defVis);
          break;
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [allOverlays, toggleOverlay, layer]);

  // Handle taucode:extension-command CustomEvent (from Command Palette, Header Actions, or File Explorer Context Menu)
  useEffect(() => {
    const onExtCommand = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        extensionId: string;
        commandId: string;
        action: string;
        context?: ExtensionContextActionPayload["context"];
      }>).detail;
      if (!detail?.extensionId) return;

      if (detail.context?.filePath) {
        approveExtensionWriteDir(detail.context.filePath, Boolean(detail.context.isDir));
      }
      if (detail.context?.workspaceRoot) {
        approveExtensionWriteDir(detail.context.workspaceRoot, true);
      }

      if (detail.action?.startsWith("tab:")) {
        if (layer === "foreground") return;
        const targetTabId = detail.action.slice("tab:".length);
        const ext = extensions.find((e) => e.id === detail.extensionId && e.enabled);
        const tabDef = ext?.contributes?.tabs?.find((t) => t.id === targetTabId);
        if (ext && tabDef) {
          window.dispatchEvent(
            new CustomEvent("terax:open-extension-tab", {
              detail: {
                extensionId: ext.id,
                tabContributionId: tabDef.id,
                title: tabDef.title || ext.display_name || ext.name,
                path: detail.context?.filePath,
                params: detail.context?.params,
              },
            }),
          );
        }
        return;
      }

      if (detail.action?.startsWith("overlay:")) {
        const targetOverlayId = detail.action.slice("overlay:".length);
        const key = `${detail.extensionId}:${targetOverlayId}`;
        const existingIframe = iframeRefs.current.get(key);

        if (detail.context) {
          const contextPayload: ExtensionContextActionPayload = {
            commandId: detail.commandId,
            action: detail.action,
            context: detail.context,
          };
          // If this layer already owns the mounted iframe, deliver immediately.
          if (existingIframe?.contentWindow) {
            existingIframe.contentWindow.postMessage(
              { type: "taucode:contextAction", payload: contextPayload },
              "*",
            );
            setOverlayVisible(detail.extensionId, targetOverlayId, true);
            return;
          }
          // Otherwise store pending context and ensure overlay becomes visible (only once from non-foreground layer or "all").
          if (layer !== "foreground") {
            const entry = allOverlays.find(
              (o) =>
                o.extension.id === detail.extensionId &&
                o.overlay.id === targetOverlayId,
            );
            if (entry) {
              useExtensionOverlayStore
                .getState()
                .setOverlayContext(detail.extensionId, targetOverlayId, contextPayload);
              setOverlayVisible(entry.extension.id, entry.overlay.id, true);
            }
          }
          return;
        }

        if (layer === "foreground") return;
        const entry = allOverlays.find(
          (o) =>
            o.extension.id === detail.extensionId &&
            o.overlay.id === targetOverlayId,
        );
        if (entry) {
          const defVis =
            entry.overlay.defaultVisible ??
            entry.overlay.placement === "background";
          toggleOverlay(entry.extension.id, entry.overlay.id, defVis);
        }
        return;
      }

      // Forward arbitrary command actions to all mounted overlays of that extension
      for (const [key, iframe] of iframeRefs.current.entries()) {
        if (key.startsWith(`${detail.extensionId}:`)) {
          iframe.contentWindow?.postMessage(
            {
              type: detail.context ? "taucode:contextAction" : "taucode:command",
              payload: {
                commandId: detail.commandId,
                action: detail.action,
                context: detail.context,
              },
            },
            "*",
          );
        }
      }
    };

    window.addEventListener("taucode:extension-command", onExtCommand);
    return () =>
      window.removeEventListener("taucode:extension-command", onExtCommand);
  }, [allOverlays, extensions, toggleOverlay, setOverlayVisible, layer]);

  // Forward generic context-menu evaluation queries to mounted overlays of each extension
  useEffect(() => {
    const onEvalContextMenu = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        requestId: string;
        extensionId: string;
        filePath: string;
        isDir: boolean;
        items: Array<{ id: string; params?: Record<string, unknown> }>;
      }>).detail;
      if (!detail?.extensionId || !detail.requestId) return;
      for (const [key, iframe] of iframeRefs.current.entries()) {
        if (key.startsWith(`${detail.extensionId}:`)) {
          iframe.contentWindow?.postMessage(
            {
              type: "taucode:evaluateContextMenu",
              payload: detail,
            },
            "*",
          );
        }
      }
    };
    window.addEventListener("taucode:extension-context-evaluate", onEvalContextMenu);
    return () =>
      window.removeEventListener("taucode:extension-context-evaluate", onEvalContextMenu);
  }, []);

  // Forward cross-host overlay broadcasts to iframes mounted in this layer
  useEffect(() => {
    const onBroadcast = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        extensionId: string;
        fromOverlayId: string;
        data: unknown;
      }>).detail;
      if (!detail?.extensionId) return;
      const senderKey = `${detail.extensionId}:${detail.fromOverlayId}`;
      for (const [key, iframe] of iframeRefs.current.entries()) {
        if (key.startsWith(`${detail.extensionId}:`) && key !== senderKey) {
          iframe.contentWindow?.postMessage(
            {
              type: "taucode:message",
              payload: {
                fromOverlayId: detail.fromOverlayId,
                data: detail.data,
              },
            },
            "*",
          );
        }
      }
    };
    window.addEventListener("taucode:overlay-broadcast", onBroadcast);
    return () =>
      window.removeEventListener("taucode:overlay-broadcast", onBroadcast);
  }, []);

  // Generic postMessage bridge for all mounted extension overlays
  useEffect(() => {
    const findSender = (source: MessageEventSource | null) => {
      if (!source) return null;
      for (const [key, iframe] of iframeRefs.current.entries()) {
        if (iframe.contentWindow === source) {
          const idx = key.indexOf(":");
          return {
            key,
            extensionId: key.slice(0, idx),
            overlayId: key.slice(idx + 1),
            iframe,
          };
        }
      }
      return null;
    };

    const handleMessage = (event: MessageEvent) => {
      if (!event.data || typeof event.data !== "object") return;
      const sender = findSender(event.source);
      if (!sender) return;

      const { type, payload } = event.data as {
        type?: string;
        payload?: Record<string, unknown>;
      };
      const { extensionId, overlayId, iframe } = sender;

      switch (type) {
        case "taucode:ready": {
          const match = overlays.find(
            (o) =>
              o.extension.id === extensionId && o.overlay.id === overlayId,
          );
          iframe.contentWindow?.postMessage(
            {
              type: "taucode:init",
              payload: {
                extensionId,
                overlayId,
                placement: match?.overlay.placement ?? "background",
                workspaceRoot,
                theme: resolvedMode,
                language,
              },
            },
            "*",
          );
          const pending = useExtensionOverlayStore
            .getState()
            .consumeOverlayContext(extensionId, overlayId);
          if (pending) {
            iframe.contentWindow?.postMessage(
              { type: "taucode:contextAction", payload: pending },
              "*",
            );
          }
          break;
        }
        case "taucode:storageGet": {
          const key = String(payload?.key ?? "");
          const requestId = payload?.requestId;
          let value: unknown = null;
          try {
            const raw = localStorage.getItem(`taucode:ext:${extensionId}:${key}`);
            value = raw !== null ? JSON.parse(raw) : null;
          } catch {
            value = null;
          }
          iframe.contentWindow?.postMessage(
            {
              type: "taucode:storageValue",
              payload: { requestId, key, value },
            },
            "*",
          );
          break;
        }
        case "taucode:storageSet": {
          const key = String(payload?.key ?? "");
          try {
            localStorage.setItem(
              `taucode:ext:${extensionId}:${key}`,
              JSON.stringify(payload?.value ?? null),
            );
          } catch {
            // ignore quota errors
          }
          break;
        }
        case "taucode:broadcast": {
          emitExtensionMessage(extensionId, sender.key, payload?.data);
          // Also keep window event for any other listeners
          window.dispatchEvent(
            new CustomEvent("taucode:overlay-broadcast", {
              detail: {
                extensionId,
                fromOverlayId: overlayId,
                data: payload?.data,
              },
            }),
          );
          break;
        }
        case "taucode:toggleOverlay": {
          const targetId = String(payload?.overlayId ?? overlayId);
          const match = overlays.find(
            (o) => o.extension.id === extensionId && o.overlay.id === targetId,
          );
          const defVis =
            match?.overlay.defaultVisible ??
            match?.overlay.placement === "background";
          toggleOverlay(extensionId, targetId, defVis);
          break;
        }
        case "taucode:closeOverlay": {
          const targetId = String(payload?.overlayId ?? overlayId);
          setOverlayVisible(extensionId, targetId, false);
          break;
        }
        case "taucode:setOverlayVisible": {
          const targetId = String(payload?.overlayId ?? overlayId);
          setOverlayVisible(extensionId, targetId, Boolean(payload?.visible));
          break;
        }
        case "taucode:setBackgroundActive": {
          setBackgroundActive(extensionId, overlayId, Boolean(payload?.active));
          break;
        }
        case "taucode:setCssVars": {
          if (payload?.vars && typeof payload.vars === "object") {
            setExtensionCssVars(
              extensionId,
              payload.vars as Record<string, string>,
            );
          }
          break;
        }
        case "taucode:clearCssVars": {
          clearExtensionCssVars(extensionId);
          break;
        }
        case "taucode:contextMenuState": {
          if (payload?.requestId && payload?.disabled && typeof payload.disabled === "object") {
            window.dispatchEvent(
              new CustomEvent("taucode:extension-context-state", {
                detail: {
                  requestId: String(payload.requestId),
                  extensionId,
                  disabled: payload.disabled as Record<string, boolean>,
                },
              }),
            );
          }
          break;
        }
        case "taucode:setThemeMode": {
          const mode = payload?.mode;
          if (mode === "light" || mode === "dark" || mode === "system") {
            void setTheme(mode as ThemePref);
          }
          break;
        }
        default:
          handleExtensionBridgeMessage(type, payload, iframe.contentWindow, {
            extensionId,
            workspaceRoot,
          });
          break;
      }
    };

    const unsubBus = subscribeExtensionMessage((msg) => {
      for (const [key, iframe] of iframeRefs.current.entries()) {
        if (key.startsWith(`${msg.extensionId}:`) && key !== msg.fromId) {
          iframe.contentWindow?.postMessage(
            {
              type: "taucode:message",
              payload: {
                fromOverlayId: msg.fromId,
                data: msg.data,
              },
            },
            "*",
          );
        }
      }
    });

    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
      unsubBus();
    };
  }, [
    overlays,
    workspaceRoot,
    resolvedMode,
    toggleOverlay,
    setOverlayVisible,
    setBackgroundActive,
    setExtensionCssVars,
    clearExtensionCssVars,
  ]);

  if (overlays.length === 0) return null;

  return (
    <>
      {overlays.map(({ extension, overlay }) => {
        const key = `${extension.id}:${overlay.id}`;
        const defaultVisible =
          overlay.defaultVisible ?? overlay.placement === "background";
        const visible =
          visibleMap[key] !== undefined ? visibleMap[key] : defaultVisible;

        const src = buildOverlaySrc(extension, overlay, resolvedMode);
        const passThrough =
          overlay.pointerEvents === "none" ||
          (overlay.pointerEvents === undefined &&
            overlay.placement === "background");

        if (overlay.placement === "background") {
          return (
            <iframe
              key={key}
              ref={(el) => {
                if (el) iframeRefs.current.set(key, el);
                else iframeRefs.current.delete(key);
              }}
              src={src}
              title={overlay.title || `${extension.display_name} Background`}
              sandbox="allow-scripts allow-same-origin"
              className={
                passThrough
                  ? "pointer-events-none fixed inset-0 h-full w-full border-0 bg-transparent"
                  : "fixed inset-0 h-full w-full border-0 bg-transparent"
              }
              style={{
                zIndex: overlay.zIndex ?? 0,
                display: visible ? "block" : "none",
              }}
            />
          );
        }

        if (!visible) return null;

        if (
          overlay.placement === "drawer-right" ||
          overlay.placement === "drawer-left"
        ) {
          const isRight = overlay.placement === "drawer-right";
          return (
            <div
              key={key}
              className={`fixed top-10 bottom-6 ${
                isRight ? "right-0 border-l" : "left-0 border-r"
              } border-border/60 bg-background/95 backdrop-blur-md shadow-2xl overflow-hidden`}
              style={{
                width: overlay.width ?? 340,
                zIndex: overlay.zIndex ?? 45,
              }}
            >
              <iframe
                ref={(el) => {
                  if (el) iframeRefs.current.set(key, el);
                  else iframeRefs.current.delete(key);
                }}
                src={src}
                title={overlay.title || extension.display_name}
                sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-modals"
                className="h-full w-full border-0 bg-transparent"
              />
            </div>
          );
        }

        // floating placement
        return (
          <div
            key={key}
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border/60 bg-background/95 backdrop-blur-md shadow-2xl overflow-hidden"
            style={{
              width: overlay.width ?? 520,
              height: overlay.height ?? 420,
              zIndex: overlay.zIndex ?? 45,
            }}
          >
            <iframe
              ref={(el) => {
                if (el) iframeRefs.current.set(key, el);
                else iframeRefs.current.delete(key);
              }}
              src={src}
              title={overlay.title || extension.display_name}
              sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-modals"
              className="h-full w-full border-0 bg-transparent"
            />
          </div>
        );
      })}
    </>
  );
}

export { hasActiveExtensionBackground };
