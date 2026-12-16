// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import { invoke } from "@tauri-apps/api/core";
import { save as saveDialog } from "@tauri-apps/plugin-dialog";
import { toast } from "sonner";

export interface ExtensionBridgeContext {
  extensionId: string;
  workspaceRoot: string | null;
}

interface ReadResult {
  kind: "text" | "binary" | "toolarge";
  content?: string;
  size?: number;
  mtime?: number;
}

/**
 * Directories explicitly approved by the user through `taucode:saveDialog`
 * during the current session (allows saving the chosen file and sidecar files
 * like `.mtl` / `.png` in that same folder).
 */
const approvedSaveDirs = new Set<string>();

function normalizePathForCompare(p: string): string {
  return p.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

function parentDirOf(p: string): string {
  const norm = p.replace(/\\/g, "/");
  const idx = norm.lastIndexOf("/");
  return idx > 0 ? norm.slice(0, idx) : norm;
}

export function approveExtensionWriteDir(filePathOrDir: string, isDir = false): void {
  const dir = isDir ? filePathOrDir : parentDirOf(filePathOrDir);
  if (dir) {
    approvedSaveDirs.add(normalizePathForCompare(dir));
  }
}

function isPathAllowedForWrite(
  targetPath: string,
  workspaceRoot: string | null,
): boolean {
  const normTarget = normalizePathForCompare(targetPath);
  if (!normTarget || normTarget.includes("..")) {
    return false;
  }
  if (workspaceRoot) {
    const normRoot = normalizePathForCompare(workspaceRoot);
    if (normTarget === normRoot || normTarget.startsWith(`${normRoot}/`)) {
      return true;
    }
  }
  const targetParent = normalizePathForCompare(parentDirOf(targetPath));
  if (approvedSaveDirs.has(targetParent)) {
    return true;
  }
  return false;
}

/**
 * Handles generic `postMessage` bridge requests from extension iframes
 * (File I/O, Save Dialog, Notifications). Returns `true` if the message was handled.
 */
export function handleExtensionBridgeMessage(
  type: string | undefined,
  payload: Record<string, unknown> | undefined,
  targetWindow: Window | null | undefined,
  ctx: ExtensionBridgeContext,
): boolean {
  if (!type) return false;

  switch (type) {
    case "taucode:fsReadFile": {
      const requestId = payload?.requestId;
      const path = typeof payload?.path === "string" ? payload.path.trim() : "";
      if (!path) {
        targetWindow?.postMessage(
          {
            type: "taucode:fsResponse",
            payload: { requestId, ok: false, error: "Missing file path" },
          },
          "*",
        );
        return true;
      }

      void invoke<ReadResult>("fs_read_file", { path, force: true })
        .then((res) => {
          if (res.kind === "text") {
            targetWindow?.postMessage(
              {
                type: "taucode:fsResponse",
                payload: {
                  requestId,
                  ok: true,
                  path,
                  content: res.content ?? "",
                  size: res.size ?? 0,
                  mtime: res.mtime ?? 0,
                },
              },
              "*",
            );
          } else {
            targetWindow?.postMessage(
              {
                type: "taucode:fsResponse",
                payload: {
                  requestId,
                  ok: false,
                  path,
                  error: `Unsupported file kind: ${res.kind}`,
                },
              },
              "*",
            );
          }
        })
        .catch((err) => {
          targetWindow?.postMessage(
            {
              type: "taucode:fsResponse",
              payload: { requestId, ok: false, path, error: String(err) },
            },
            "*",
          );
        });
      return true;
    }

    case "taucode:fsWriteFile": {
      const requestId = payload?.requestId;
      const path = typeof payload?.path === "string" ? payload.path.trim() : "";
      const content = typeof payload?.content === "string" ? payload.content : null;
      const encoding = payload?.encoding === "base64" ? "base64" : "utf8";

      if (!path || content === null) {
        targetWindow?.postMessage(
          {
            type: "taucode:fsResponse",
            payload: { requestId, ok: false, error: "Missing path or content" },
          },
          "*",
        );
        return true;
      }

      if (!isPathAllowedForWrite(path, ctx.workspaceRoot)) {
        targetWindow?.postMessage(
          {
            type: "taucode:fsResponse",
            payload: {
              requestId,
              ok: false,
              path,
              error: "Write path must be inside the active workspace or chosen via save dialog",
            },
          },
          "*",
        );
        return true;
      }

      const promise =
        encoding === "base64"
          ? invoke<number>("fs_write_binary_file", {
              path,
              contentBase64: content,
              source: `extension:${ctx.extensionId}`,
            })
          : invoke<number>("fs_write_file", {
              path,
              content,
              source: `extension:${ctx.extensionId}`,
            });

      void promise
        .then((mtime) => {
          targetWindow?.postMessage(
            {
              type: "taucode:fsResponse",
              payload: { requestId, ok: true, path, mtime },
            },
            "*",
          );
        })
        .catch((err) => {
          targetWindow?.postMessage(
            {
              type: "taucode:fsResponse",
              payload: { requestId, ok: false, path, error: String(err) },
            },
            "*",
          );
        });
      return true;
    }

    case "taucode:saveDialog": {
      const requestId = payload?.requestId;
      const defaultPath =
        typeof payload?.defaultPath === "string" ? payload.defaultPath : undefined;
      const title =
        typeof payload?.title === "string" ? payload.title : undefined;
      const filters = Array.isArray(payload?.filters)
        ? (payload.filters as Array<{ name: string; extensions: string[] }>)
        : undefined;

      void saveDialog({ defaultPath, title, filters })
        .then((selected) => {
          if (selected) {
            approvedSaveDirs.add(normalizePathForCompare(parentDirOf(selected)));
          }
          targetWindow?.postMessage(
            {
              type: "taucode:saveDialogResult",
              payload: { requestId, ok: true, path: selected ?? null },
            },
            "*",
          );
        })
        .catch((err) => {
          targetWindow?.postMessage(
            {
              type: "taucode:saveDialogResult",
              payload: { requestId, ok: false, path: null, error: String(err) },
            },
            "*",
          );
        });
      return true;
    }

    case "taucode:notify": {
      const message =
        typeof payload?.message === "string" ? payload.message : "";
      if (!message) return true;
      const description =
        typeof payload?.description === "string"
          ? payload.description
          : undefined;
      const level =
        typeof payload?.level === "string" ? payload.level : "info";
      const opts = description ? { description } : undefined;
      if (level === "success") toast.success(message, opts);
      else if (level === "error") toast.error(message, opts);
      else if (level === "warning") toast.warning(message, opts);
      else toast.info(message, opts);
      return true;
    }

    default:
      return false;
  }
}
