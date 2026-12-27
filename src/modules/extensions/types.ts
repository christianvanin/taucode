// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

export interface ExtensionTabContribution {
  id: string;
  title: string;
  icon?: string;
  renderType: "webview" | "esm" | "custom-editor";
  entry?: string;
  fileExtensions?: string[];
  singleton?: boolean;
  keepAlive?: boolean;
  showInNewTabMenu?: boolean;
  showInSettings?: boolean;
}

export interface ExtensionSettingsContribution {
  id: string;
  title: string;
  icon?: string;
  renderType: "declarative" | "custom";
  schema?: {
    fields: Array<{
      key: string;
      label: string;
      type: "string" | "boolean" | "number" | "select";
      options?: string[];
      default?: unknown;
      description?: string;
    }>;
  };
  entry?: string;
}

export interface ExtensionSkillContribution {
  name: string;
  path: string;
}

export interface ExtensionMcpServerContribution {
  command: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
}

export interface ExtensionCommandContribution {
  id: string;
  title: string;
  action: string;
  icon?: string;
}

export interface ExtensionOverlayContribution {
  id: string;
  title?: string;
  placement: "background" | "drawer-right" | "drawer-left" | "floating";
  entry: string;
  defaultVisible?: boolean;
  width?: number;
  height?: number;
  zIndex?: number;
  pointerEvents?: "none" | "auto";
  shortcut?: string;
}

export interface ExtensionHeaderActionContribution {
  id: string;
  title: string;
  tooltip?: string;
  icon?: string;
  action: string;
  toggleOverlay?: string;
}

export interface ExtensionContextMenuContribution {
  id: string;
  title: string;
  titleI18n?: Record<string, string>;
  icon?: string;
  /** "file" | "dir" | "any" (default "file") */
  target?: "file" | "dir" | "any";
  fileExtensions?: string[];
  action: string;
  params?: Record<string, unknown>;
  submenu?: string;
  submenuI18n?: Record<string, string>;
}

export interface ExtensionContributes {
  tabs?: ExtensionTabContribution[];
  settings?: ExtensionSettingsContribution[];
  skills?: ExtensionSkillContribution[];
  mcpServers?: Record<string, ExtensionMcpServerContribution>;
  commands?: ExtensionCommandContribution[];
  overlays?: ExtensionOverlayContribution[];
  headerActions?: ExtensionHeaderActionContribution[];
  contextMenus?: ExtensionContextMenuContribution[];
}

export type ExtensionIcon =
  | string
  | {
      light?: string;
      dark?: string;
    };

export interface ExtensionManifest {
  id: string;
  name: string;
  version: string;
  displayName?: string;
  description?: string;
  author?: string;
  icon?: ExtensionIcon;
  iconLight?: string;
  iconDark?: string;
  homepage?: string;
  displayNameI18n?: Record<string, string>;
  descriptionI18n?: Record<string, string>;
  minTaucodeVersion?: string;
  contributes?: ExtensionContributes;
}

export interface ExtensionInfo {
  id: string;
  name: string;
  version: string;
  display_name: string;
  description: string;
  author: string;
  icon_path: string | null;
  icon_path_light?: string | null;
  icon_path_dark?: string | null;
  homepage: string | null;
  display_name_i18n?: Record<string, string> | null;
  description_i18n?: Record<string, string> | null;
  dir_path: string;
  enabled: boolean;
  contributes: ExtensionContributes;
}

export interface AwesomeExtensionEntry {
  id: string;
  name: string;
  description?: string;
  author?: string;
  repoUrl: string;
  homepage?: string;
  icon?: string;
  iconLight?: string;
  iconDark?: string;
  tags?: string[];
}

export function getExtensionIconPath(
  extension: ExtensionInfo,
  resolvedMode: "light" | "dark" = "dark",
): string | null {
  if (resolvedMode === "light") {
    return extension.icon_path_light || extension.icon_path || extension.icon_path_dark || null;
  }
  return extension.icon_path_dark || extension.icon_path || extension.icon_path_light || null;
}

export function resolveExtensionText(
  fallback: string,
  i18nMap: Record<string, string> | null | undefined,
  language: string,
): string {
  if (!i18nMap) return fallback;
  const shortLang = language.toLowerCase().split("-")[0];
  return i18nMap[language] || i18nMap[shortLang] || i18nMap.en || fallback;
}
