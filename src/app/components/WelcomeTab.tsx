// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import { openUrl } from "@tauri-apps/plugin-opener";
import { TauWatermark } from "@/components/icons/TerminalTauIcon";
import { MOD_KEY } from "@/lib/platform";
import { useTranslation } from "@/modules/i18n";
import {
  ComputerTerminal02Icon,
  FileAddIcon,
  FolderOpenIcon,
  PackageIcon,
  Settings02Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

export interface WelcomeTabProps {
  workspaceRoot: string | null;
  onNewFile?: () => void;
  onOpenFolder?: () => void;
  onNewTerminal?: () => void;
  onOpenExtensions?: () => void;
  onOpenSettings?: () => void;
  onOpenCommandPalette?: () => void;
}

const COPY: Record<
  string,
  {
    subtitle: string;
    start: string;
    newFile: string;
    openFolder: string;
    newTerminal: string;
    browseExtensions: string;
    shortcuts: string;
    commandPalette: string;
    openSettings: string;
    discover: string;
    redditTitle: string;
    redditDesc: string;
    extensionsCardTitle: string;
    extensionsCardDesc: string;
    settingsCardTitle: string;
    settingsCardDesc: string;
    workspaceLabel: string;
  }
> = {
  it: {
    subtitle: "Ambiente di sviluppo AI-native",
    start: "Inizia",
    newFile: "Nuovo file...",
    openFolder: "Apri cartella...",
    newTerminal: "Nuovo terminale",
    browseExtensions: "Gestisci estensioni",
    shortcuts: "Scorciatoie rapide",
    commandPalette: "Tavolozza comandi",
    openSettings: "Impostazioni",
    discover: "Risorse e Community",
    redditTitle: "Community r/taucode",
    redditDesc: "Scopri novità, estensioni della community e condividi le tue estensioni su Reddit.",
    extensionsCardTitle: "Estensioni",
    extensionsCardDesc: "Installa estensioni modulari, viewer dedicati, skill AI e server MCP.",
    settingsCardTitle: "Personalizza TauCode",
    settingsCardDesc: "Configura temi, scorciatoie, editor, LSP e integrazioni AI.",
    workspaceLabel: "Workspace attivo",
  },
  fr: {
    subtitle: "Environnement de développement IA-natif",
    start: "Démarrer",
    newFile: "Nouveau fichier...",
    openFolder: "Ouvrir un dossier...",
    newTerminal: "Nouveau terminal",
    browseExtensions: "Gérer les extensions",
    shortcuts: "Raccourcis rapides",
    commandPalette: "Palette de commandes",
    openSettings: "Paramètres",
    discover: "Ressources & Communauté",
    redditTitle: "Communauté r/taucode",
    redditDesc: "Découvrez les nouveautés, les extensions et partagez les vôtres sur Reddit.",
    extensionsCardTitle: "Extensions",
    extensionsCardDesc: "Installez des extensions modulaires, des visionneuses, des skills IA et des serveurs MCP.",
    settingsCardTitle: "Personnaliser TauCode",
    settingsCardDesc: "Configurez thèmes, raccourcis, éditeur, LSP et intégrations IA.",
    workspaceLabel: "Espace de travail actif",
  },
  de: {
    subtitle: "KI-native Entwicklungsumgebung",
    start: "Start",
    newFile: "Neue Datei...",
    openFolder: "Ordner öffnen...",
    newTerminal: "Neues Terminal",
    browseExtensions: "Erweiterungen verwalten",
    shortcuts: "Schnelltasten",
    commandPalette: "Befehlspalette",
    openSettings: "Einstellungen",
    discover: "Ressourcen & Community",
    redditTitle: "r/taucode Community",
    redditDesc: "Entdecke Neuigkeiten, Community-Erweiterungen und veröffentliche eigene auf Reddit.",
    extensionsCardTitle: "Erweiterungen",
    extensionsCardDesc: "Installiere modulare Erweiterungen, Viewer, KI-Skills und MCP-Server.",
    settingsCardTitle: "TauCode anpassen",
    settingsCardDesc: "Konfiguriere Themes, Tastenkürzel, Editor, LSP und KI-Integrationen.",
    workspaceLabel: "Aktiver Arbeitsbereich",
  },
  es: {
    subtitle: "Entorno de desarrollo nativo con IA",
    start: "Comenzar",
    newFile: "Nuevo archivo...",
    openFolder: "Abrir carpeta...",
    newTerminal: "Nuevo terminal",
    browseExtensions: "Gestionar extensiones",
    shortcuts: "Atajos rápidos",
    commandPalette: "Paleta de comandos",
    openSettings: "Configuración",
    discover: "Recursos y Comunidad",
    redditTitle: "Comunidad r/taucode",
    redditDesc: "Descubre novedades, extensiones de la comunidad y publica las tuyas en Reddit.",
    extensionsCardTitle: "Extensiones",
    extensionsCardDesc: "Instala extensiones modulares, visores, skills de IA y servidores MCP.",
    settingsCardTitle: "Personalizar TauCode",
    settingsCardDesc: "Configura temas, atajos, editor, LSP e integraciones de IA.",
    workspaceLabel: "Espacio de trabajo activo",
  },
  en: {
    subtitle: "AI-native developer environment",
    start: "Start",
    newFile: "New File...",
    openFolder: "Open Folder...",
    newTerminal: "New Terminal",
    browseExtensions: "Browse Extensions",
    shortcuts: "Quick Shortcuts",
    commandPalette: "Command Palette",
    openSettings: "Settings",
    discover: "Resources & Community",
    redditTitle: "r/taucode Community",
    redditDesc: "Check out news, community extensions, and publish your own extensions on Reddit.",
    extensionsCardTitle: "Extensions",
    extensionsCardDesc: "Install modular extensions, custom viewers, AI skills, and MCP servers.",
    settingsCardTitle: "Customize TauCode",
    settingsCardDesc: "Configure themes, keybindings, editor preferences, LSP, and AI integrations.",
    workspaceLabel: "Active workspace",
  },
};

export function WelcomeTab({
  workspaceRoot,
  onNewFile,
  onOpenFolder,
  onNewTerminal,
  onOpenExtensions,
  onOpenSettings,
  onOpenCommandPalette,
}: WelcomeTabProps) {
  const { language } = useTranslation();
  const shortLang = (language || "en").toLowerCase().split("-")[0];
  const copy = COPY[shortLang] || COPY.en;

  return (
    <div className="absolute inset-0 z-10 flex select-none items-center justify-center overflow-y-auto bg-background px-8 py-10">
      <div className="w-full max-w-4xl">
        {/* Header */}
        <div className="mb-10 flex items-center gap-4">
          <TauWatermark className="h-12 w-auto shrink-0 opacity-90" />
          <div className="min-w-0">
            <h1 className="text-3xl font-light tracking-tight text-foreground">
              TauCode
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {copy.subtitle}
            </p>
            {workspaceRoot && (
              <p
                className="mt-1 truncate text-xs text-muted-foreground/70"
                title={workspaceRoot}
              >
                {copy.workspaceLabel}: <span className="font-mono">{workspaceRoot}</span>
              </p>
            )}
          </div>
        </div>

        {/* VS Code-style two-column grid */}
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
          {/* Left column: Start + Shortcuts */}
          <div className="flex flex-col gap-8">
            <section>
              <h2 className="mb-3 text-sm font-medium text-foreground/90">
                {copy.start}
              </h2>
              <div className="flex flex-col gap-1">
                {onNewFile && (
                  <button
                    type="button"
                    onClick={onNewFile}
                    className="group flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm text-primary transition-colors hover:bg-accent/60"
                  >
                    <HugeiconsIcon icon={FileAddIcon} size={16} className="shrink-0" />
                    <span>{copy.newFile}</span>
                  </button>
                )}
                {onOpenFolder && (
                  <button
                    type="button"
                    onClick={onOpenFolder}
                    className="group flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm text-primary transition-colors hover:bg-accent/60"
                  >
                    <HugeiconsIcon icon={FolderOpenIcon} size={16} className="shrink-0" />
                    <span>{copy.openFolder}</span>
                  </button>
                )}
                {onNewTerminal && (
                  <button
                    type="button"
                    onClick={onNewTerminal}
                    className="group flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm text-primary transition-colors hover:bg-accent/60"
                  >
                    <HugeiconsIcon icon={ComputerTerminal02Icon} size={16} className="shrink-0" />
                    <span>{copy.newTerminal}</span>
                  </button>
                )}
                {onOpenExtensions && (
                  <button
                    type="button"
                    onClick={onOpenExtensions}
                    className="group flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm text-primary transition-colors hover:bg-accent/60"
                  >
                    <HugeiconsIcon icon={PackageIcon} size={16} className="shrink-0" />
                    <span>{copy.browseExtensions}</span>
                  </button>
                )}
              </div>
            </section>

            <section>
              <h2 className="mb-3 text-sm font-medium text-foreground/90">
                {copy.shortcuts}
              </h2>
              <div className="flex flex-col gap-2 text-xs text-muted-foreground">
                {onOpenCommandPalette && (
                  <button
                    type="button"
                    onClick={onOpenCommandPalette}
                    className="flex items-center justify-between rounded-md px-2 py-1.5 transition-colors hover:bg-accent/50 hover:text-foreground"
                  >
                    <span className="flex items-center gap-2">
                      <HugeiconsIcon icon={Search01Icon} size={14} className="shrink-0" />
                      {copy.commandPalette}
                    </span>
                    <kbd className="rounded border border-border/70 bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] text-foreground/80">
                      {MOD_KEY}+K
                    </kbd>
                  </button>
                )}
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="flex items-center justify-between rounded-md px-2 py-1.5 transition-colors hover:bg-accent/50 hover:text-foreground"
                  >
                    <span className="flex items-center gap-2">
                      <HugeiconsIcon icon={Settings02Icon} size={14} className="shrink-0" />
                      {copy.openSettings}
                    </span>
                    <kbd className="rounded border border-border/70 bg-muted/50 px-1.5 py-0.5 font-mono text-[11px] text-foreground/80">
                      {MOD_KEY}+,
                    </kbd>
                  </button>
                )}
              </div>
            </section>
          </div>

          {/* Right column: Walkthrough / Community Cards */}
          <section>
            <h2 className="mb-3 text-sm font-medium text-foreground/90">
              {copy.discover}
            </h2>
            <div className="flex flex-col gap-3">
              {/* r/taucode Community Card */}
              <button
                type="button"
                onClick={() => void openUrl("https://www.reddit.com/r/taucode/")}
                className="group flex items-start gap-3.5 rounded-lg border border-border/60 bg-card/60 p-3.5 text-left transition-all hover:border-primary/40 hover:bg-accent/40"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 216 216"
                  className="mt-0.5 size-6 shrink-0"
                  aria-hidden="true"
                >
                  <path
                    fill="#ff4500"
                    d="M108 0C48.35 0 0 48.35 0 108c0 29.82 12.09 56.82 31.63 76.37l-20.57 20.57C6.98 209.02 9.87 216 15.64 216H108c59.65 0 108-48.35 108-108S167.65 0 108 0Z"
                  />
                  <circle cx="169.22" cy="106.98" r="25.22" fill="#ffffff" />
                  <circle cx="46.78" cy="106.98" r="25.22" fill="#ffffff" />
                  <ellipse cx="108.06" cy="128.64" fill="#ffffff" rx="72" ry="54" />
                  <circle cx="79" cy="118" r="11" fill="#ff4500" />
                  <circle cx="137" cy="118" r="11" fill="#ff4500" />
                  <path
                    fill="none"
                    stroke="#172e35"
                    strokeLinecap="round"
                    strokeWidth="7"
                    d="M84 148c12 10 36 10 48 0"
                  />
                  <circle cx="147.49" cy="49.43" r="17.87" fill="#ffffff" />
                  <path
                    fill="none"
                    stroke="#ffffff"
                    strokeLinecap="round"
                    strokeWidth="8"
                    d="M108 75c0-18 14-27 32-27"
                  />
                </svg>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground group-hover:text-primary">
                    {copy.redditTitle}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {copy.redditDesc}
                  </p>
                </div>
              </button>

              {/* Extensions Card */}
              {onOpenExtensions && (
                <button
                  type="button"
                  onClick={onOpenExtensions}
                  className="group flex items-start gap-3.5 rounded-lg border border-border/60 bg-card/60 p-3.5 text-left transition-all hover:border-primary/40 hover:bg-accent/40"
                >
                  <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary">
                    <HugeiconsIcon icon={PackageIcon} size={15} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-foreground group-hover:text-primary">
                      {copy.extensionsCardTitle}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      {copy.extensionsCardDesc}
                    </p>
                  </div>
                </button>
              )}

              {/* Settings Card */}
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="group flex items-start gap-3.5 rounded-lg border border-border/60 bg-card/60 p-3.5 text-left transition-all hover:border-primary/40 hover:bg-accent/40"
                >
                  <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-foreground/80">
                    <HugeiconsIcon icon={Settings02Icon} size={15} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-foreground group-hover:text-primary">
                      {copy.settingsCardTitle}
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      {copy.settingsCardDesc}
                    </p>
                  </div>
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
