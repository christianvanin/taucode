// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import { Tabs as TabsPrimitive } from "radix-ui";
import type { SettingsTab as AppSettingsTab } from "@/modules/tabs/lib/useTabs";
import { usePreferencesStore } from "@/modules/settings/preferences";
import {
  ServerStack01Icon,
  Settings01Icon,
  SourceCodeIcon,
  HammerIcon,
  PackageIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { type ComponentType, lazy, Suspense, useEffect, useState, useMemo } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { useTranslation } from "@/modules/i18n";
import { GeneralSection } from "./sections/GeneralSection";
import { useExtensionsStore } from "@/modules/extensions/store";
import { ExtensionRegistry } from "@/modules/extensions/ExtensionRegistry";

// Lazy-load heavier sections to drastically reduce initial Settings bundle size and startup latency
const EditorSection = lazy(() =>
  import("./sections/EditorSection").then((m) => ({ default: m.EditorSection })),
);
const AiSection = lazy(() =>
  import("./sections/AiSection").then((m) => ({ default: m.AiSection })),
);
const ExtensionsSection = lazy(() =>
  import("./sections/ExtensionsSection").then((m) => ({ default: m.ExtensionsSection })),
);
const LspSection = lazy(() =>
  import("./sections/LspSection").then((m) => ({ default: m.LspSection })),
);
const RunnersSection = lazy(() =>
  import("./sections/RunnersSection").then((m) => ({ default: m.RunnersSection })),
);

function SectionSkeleton() {
  return (
    <div className="flex flex-col gap-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-6 w-32 bg-muted/60 rounded" />
        <div className="h-4 w-60 bg-muted/30 rounded" />
      </div>
      <div className="space-y-4 pt-4">
        <div className="h-12 w-full bg-muted/20 rounded-lg border border-border/30" />
        <div className="h-12 w-full bg-muted/20 rounded-lg border border-border/30" />
        <div className="h-12 w-full bg-muted/20 rounded-lg border border-border/30" />
      </div>
    </div>
  );
}

interface TabItem {
  id: string;
  label: string;
  icon?: typeof Settings01Icon;
  imgSrc?: string;
  component: ComponentType;
}

const STATIC_TABS: TabItem[] = [
  {
    id: "general",
    label: "General",
    icon: Settings01Icon,
    component: GeneralSection,
  },
  {
    id: "editor",
    label: "Editor",
    icon: SourceCodeIcon,
    component: EditorSection,
  },
  {
    id: "ai",
    label: "AI & Skills",
    imgSrc: "/antigravity/antigravity.svg",
    component: AiSection,
  },
  {
    id: "extensions",
    label: "Estensioni",
    icon: PackageIcon,
    component: ExtensionsSection,
  },
  {
    id: "lsp",
    label: "LSP Servers",
    icon: ServerStack01Icon,
    component: LspSection,
  },
  {
    id: "runners",
    label: "TauCode",
    icon: HammerIcon,
    component: RunnersSection,
  },
];

function ExtensionSettingHost({
  extensionId,
  entry,
  title,
}: {
  extensionId: string;
  entry?: string;
  title: string;
}) {
  const extension = useExtensionsStore((s) =>
    s.extensions.find((e) => e.id === extensionId),
  );
  if (!extension || !entry) {
    return (
      <div className="flex flex-col items-center justify-center p-8 text-center text-xs text-muted-foreground border border-dashed rounded-lg">
        <HugeiconsIcon icon={PackageIcon} size={28} className="text-muted-foreground/50 mb-2" />
        <p className="font-semibold text-foreground">{title}</p>
        <p className="text-[11px] mt-1">Nessuna interfaccia utente HTML specificata per questa sezione.</p>
      </div>
    );
  }

  const cleanEntry = entry.replace(/^[\\/]/, "");
  const normalizedPath = `${extension.dir_path}/${cleanEntry}`.replace(/\\/g, "/");
  const iframeSrc = convertFileSrc(normalizedPath);

  return (
    <div className="w-full min-h-[500px] border border-border/40 rounded-lg overflow-hidden bg-background">
      <iframe
        src={iframeSrc}
        title={title}
        className="w-full min-h-[550px] border-0"
        sandbox="allow-scripts allow-forms allow-same-origin allow-popups allow-modals"
      />
    </div>
  );
}

export function SettingsApp({ tab }: { tab?: AppSettingsTab }) {
  const { t } = useTranslation();
  const [active, setActive] = useState<string>(tab?.activeSettingsTab ?? "general");
  const init = usePreferencesStore((s) => s.init);
  const extensions = useExtensionsStore((s) => s.extensions);

  const staticTabs: TabItem[] = useMemo(
    () => [
      {
        id: "general",
        label: t("settings.nav.general"),
        icon: Settings01Icon,
        component: GeneralSection,
      },
      {
        id: "editor",
        label: t("settings.nav.editor"),
        icon: SourceCodeIcon,
        component: EditorSection,
      },
      {
        id: "ai",
        label: t("settings.nav.ai"),
        imgSrc: "/antigravity/antigravity.svg",
        component: AiSection,
      },
      {
        id: "extensions",
        label: t("settings.nav.extensions"),
        icon: PackageIcon,
        component: ExtensionsSection,
      },
      {
        id: "lsp",
        label: t("settings.nav.lsp"),
        icon: ServerStack01Icon,
        component: LspSection,
      },
      {
        id: "runners",
        label: t("settings.nav.runners"),
        icon: HammerIcon,
        component: RunnersSection,
      },
    ],
    [t],
  );

  const allTabs = useMemo(() => {
    const extSettings = ExtensionRegistry.getActiveSettings();
    const custom: TabItem[] = extSettings.map(({ extension, settings }) => ({
      id: `ext.${extension.id}.${settings.id}`,
      label: settings.title,
      icon: PackageIcon,
      component: () => (
        <ExtensionSettingHost
          extensionId={extension.id}
          entry={settings.entry}
          title={settings.title}
        />
      ),
    }));
    return [...staticTabs, ...custom];
  }, [staticTabs, extensions]);

  const ActiveSection = allTabs.find((t) => t.id === active)?.component || STATIC_TABS[0].component;

  useEffect(() => {
    void init();
  }, [init]);

  useEffect(() => {
    if (tab?.activeSettingsTab) {
      setActive(tab.activeSettingsTab);
    }
  }, [tab?.activeSettingsTab]);

  useEffect(() => {
    // Quietly prefetch secondary sections in background after initial render
    const timer = setTimeout(() => {
      void import("./sections/EditorSection");
      void import("./sections/AiSection");
      void import("./sections/ExtensionsSection");
      void import("./sections/LspSection");
      void import("./sections/RunnersSection");
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-background text-foreground select-none">
      <header className="flex h-10 shrink-0 items-stretch bg-card">
        <TabsPrimitive.Root
          value={active}
          onValueChange={(v) => setActive(v)}
          orientation="horizontal"
          className="h-full w-full flex-1"
          data-tauri-drag-region
        >
          <TabsPrimitive.List className="flex h-full w-full items-stretch overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {allTabs.map((t) => (
              <TabsPrimitive.Trigger
                key={t.id}
                value={t.id}
                className="inline-flex h-full min-w-fit flex-1 items-center justify-center gap-1.5 whitespace-nowrap border-r border-border/60 bg-clip-padding px-4 text-[12px] font-medium text-muted-foreground shadow-[inset_0_-1px_0_var(--border)] outline-none transition-colors last:border-r-0 hover:text-foreground focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-[inset_0_-2px_0_var(--foreground)] data-[state=inactive]:hover:bg-foreground/[0.04]"
              >
                {t.imgSrc ? (
                  <img
                    src={t.imgSrc}
                    alt={t.label}
                    className="size-3.5 shrink-0 object-contain"
                  />
                ) : t.icon ? (
                  <HugeiconsIcon icon={t.icon} size={13} strokeWidth={1.75} />
                ) : null}
                <span>{t.label}</span>
              </TabsPrimitive.Trigger>
            ))}
          </TabsPrimitive.List>
        </TabsPrimitive.Root>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto px-8 pt-6 pb-7 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div
          className={
            active === "ai"
              ? "mx-auto w-full max-w-6xl"
              : "mx-auto w-full max-w-160"
          }
        >
          <Suspense fallback={<SectionSkeleton />}>
            {ActiveSection && <ActiveSection />}
          </Suspense>
        </div>
      </main>
    </div>
  );
}
