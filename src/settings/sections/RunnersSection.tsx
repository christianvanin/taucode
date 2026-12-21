// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { IS_WINDOWS } from "@/lib/platform";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/modules/i18n";
import { usePreferencesStore } from "@/modules/settings/preferences";
import { setTauCodeTemplates } from "@/modules/settings/store";
import {
  getTemplatesForProject,
  type ProjectType,
} from "@/modules/taucode/projectAnalyzer";
import { useTheme } from "@/modules/theme";
import {
  ArrowReloadHorizontalIcon,
  Cancel01Icon,
  CommandLineIcon,
  Copy01Icon,
  HammerIcon,
  PlayIcon,
  Search01Icon,
  Tick02Icon,
  UnfoldMoreIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { SectionHeader } from "../components/SectionHeader";
import { SettingRow } from "../components/SettingRow";

type PlatformTab = "unix" | "win";

type TemplateFields = {
  compileSh: string;
  compileBat: string;
  runSh: string;
  runBat: string;
};

const PROJECT_GROUPS: {
  label: string;
  options: { value: ProjectType; label: string }[];
}[] = [
  {
    label: "Web & JavaScript",
    options: [
      { value: "node_npm", label: "Node.js (npm)" },
      { value: "node_yarn", label: "Node.js (yarn)" },
      { value: "node_pnpm", label: "Node.js (pnpm)" },
      { value: "node_bun", label: "Node.js (bun)" },
      { value: "deno", label: "Deno" },
      { value: "nest_js", label: "NestJS" },
      { value: "vue_cli", label: "Vue CLI" },
      { value: "nextjs", label: "Next.js" },
      { value: "vite", label: "Vite" },
      { value: "astro", label: "Astro" },
      { value: "nuxt", label: "Nuxt (Vue)" },
      { value: "sveltekit", label: "SvelteKit" },
      { value: "angular", label: "Angular" },
      { value: "solidjs", label: "SolidJS" },
      { value: "qwik", label: "Qwik" },
    ],
  },
  {
    label: "Rust & Systems",
    options: [
      { value: "rust_cargo", label: "Rust (Cargo)" },
      { value: "tauri", label: "Tauri" },
      { value: "wasm_pack", label: "Wasm-Pack" },
      { value: "zig", label: "Zig" },
      { value: "c_cmake", label: "C/C++ (CMake)" },
      { value: "c_make", label: "C/C++ (Make)" },
      { value: "c_meson", label: "C/C++ (Meson/Ninja)" },
      { value: "c_xmake", label: "C/C++ (XMake)" },
      { value: "c_pure", label: "C (gcc)" },
      { value: "cpp_pure", label: "C++ (g++)" },
    ],
  },
  {
    label: "Python",
    options: [
      { value: "python_uv", label: "Python (uv)" },
      { value: "python_poetry", label: "Python (Poetry)" },
      { value: "python_pipenv", label: "Python (Pipenv)" },
      { value: "python_pip", label: "Python (pip)" },
      { value: "python_pure", label: "Python (Pure)" },
      { value: "django", label: "Django" },
      { value: "fastapi_flask", label: "FastAPI / Flask" },
    ],
  },
  {
    label: "Go",
    options: [
      { value: "go_modules", label: "Go Modules" },
      { value: "go_taskfile", label: "Go (Taskfile)" },
    ],
  },
  {
    label: "JVM",
    options: [
      { value: "java_maven", label: "Java/Kotlin (Maven)" },
      { value: "java_gradle", label: "Java/Kotlin (Gradle)" },
      { value: "spring_boot", label: "Spring Boot" },
      { value: "scala_sbt", label: "Scala (SBT)" },
      { value: "clojure_lein", label: "Clojure (Leiningen)" },
      { value: "java_pure", label: "Java (javac)" },
    ],
  },
  {
    label: "Mobile & Cross Platform",
    options: [
      { value: "flutter", label: "Flutter" },
      { value: "react_native", label: "React Native" },
      { value: "expo", label: "Expo" },
      { value: "swift", label: "Swift" },
      { value: "android_gradle", label: "Android (Gradle)" },
    ],
  },
  {
    label: "Game Development",
    options: [
      { value: "godot", label: "Godot" },
      { value: "unity", label: "Unity" },
      { value: "unreal", label: "Unreal Engine" },
      { value: "love2d", label: "LÖVE 2D" },
    ],
  },
  {
    label: "Web3",
    options: [
      { value: "foundry", label: "Foundry" },
      { value: "hardhat", label: "Hardhat" },
      { value: "anchor", label: "Anchor (Solana)" },
    ],
  },
  {
    label: "Science & Data",
    options: [
      { value: "julia", label: "Julia" },
      { value: "r_lang", label: "R Ecosystem" },
      { value: "mojo", label: "Mojo" },
    ],
  },
  {
    label: "Other Languages & Tools",
    options: [
      { value: "dotnet", label: ".NET (C#/F#)" },
      { value: "php_composer", label: "PHP (Composer)" },
      { value: "php_laravel", label: "Laravel" },
      { value: "php_symfony", label: "Symfony" },
      { value: "ruby_bundler", label: "Ruby (Bundler)" },
      { value: "ruby_rails", label: "Ruby on Rails" },
      { value: "ruby_pure", label: "Ruby (Pure)" },
      { value: "elixir_mix", label: "Elixir (Mix)" },
      { value: "erlang_rebar3", label: "Erlang (Rebar3)" },
      { value: "gleam", label: "Gleam" },
      { value: "haskell_cabal", label: "Haskell (Cabal)" },
      { value: "haskell_stack", label: "Haskell (Stack)" },
      { value: "ocaml_dune", label: "OCaml (Dune)" },
      { value: "nim", label: "Nim" },
      { value: "crystal", label: "Crystal" },
      { value: "lua_pure", label: "Lua (Pure)" },
      { value: "shell_script", label: "Shell Script (Bash)" },
      { value: "docker", label: "Docker Compose" },
      { value: "generic", label: "Generic / Other" },
    ],
  },
];

type TargetIconSpec = {
  src: string;
  darkSrc?: string;
  invertDark?: boolean;
};

const TARGET_ICONS: Partial<Record<ProjectType, TargetIconSpec>> = {
  // Web & JavaScript
  node_npm: { src: "/runner-icons/npm.svg" },
  node_yarn: { src: "/runner-icons/yarn.svg" },
  node_pnpm: { src: "/runner-icons/pnpm.svg" },
  node_bun: { src: "/runner-icons/bun.svg" },
  deno: { src: "/runner-icons/deno.svg", invertDark: true },
  nest_js: { src: "/runner-icons/nestjs.svg" },
  vue_cli: { src: "/lsp-icons/vue.svg" },
  nextjs: { src: "/runner-icons/nextjs.svg", invertDark: true },
  vite: { src: "/runner-icons/vite.svg" },
  astro: {
    src: "/runner-icons/astro.svg",
    darkSrc: "/runner-icons/astro-dark.svg",
  },
  nuxt: { src: "/runner-icons/nuxt.svg" },
  sveltekit: { src: "/lsp-icons/svelte.svg" },
  angular: { src: "/runner-icons/angular.svg" },
  solidjs: { src: "/runner-icons/solidjs.svg" },
  qwik: { src: "/runner-icons/qwik.svg" },

  // Rust & Systems
  rust_cargo: { src: "/lsp-icons/rust.svg", invertDark: true },
  tauri: { src: "/runner-icons/tauri.svg" },
  wasm_pack: { src: "/runner-icons/wasm.svg" },
  zig: { src: "/lsp-icons/zig.svg" },
  c_cmake: { src: "/runner-icons/cmake.svg" },
  c_make: { src: "/runner-icons/gcc.svg" },
  c_meson: { src: "/runner-icons/meson.svg" },
  c_xmake: { src: "/runner-icons/xmake.svg" },
  c_pure: { src: "/runner-icons/c.svg" },
  cpp_pure: { src: "/lsp-icons/cpp.svg" },

  // Python
  python_uv: { src: "/runner-icons/uv.svg" },
  python_poetry: { src: "/runner-icons/poetry.svg" },
  python_pipenv: { src: "/lsp-icons/python.svg" },
  python_pip: { src: "/runner-icons/pypi.svg" },
  python_pure: { src: "/lsp-icons/python.svg" },
  django: { src: "/runner-icons/django.svg" },
  fastapi_flask: { src: "/runner-icons/fastapi.svg" },

  // Go
  go_modules: { src: "/lsp-icons/go.svg" },
  go_taskfile: { src: "/runner-icons/taskfile.svg" },

  // JVM
  java_maven: { src: "/runner-icons/maven.svg" },
  java_gradle: { src: "/runner-icons/gradle.svg", invertDark: true },
  spring_boot: { src: "/runner-icons/spring.svg" },
  scala_sbt: { src: "/runner-icons/scala.svg" },
  clojure_lein: { src: "/runner-icons/clojure.svg" },
  java_pure: { src: "/runner-icons/java.svg" },

  // Mobile & Cross Platform
  flutter: { src: "/runner-icons/flutter.svg" },
  react_native: { src: "/runner-icons/react.svg" },
  expo: { src: "/runner-icons/expo.svg", invertDark: true },
  swift: { src: "/lsp-icons/swift.svg" },
  android_gradle: { src: "/runner-icons/android.svg" },

  // Game Development
  godot: { src: "/runner-icons/godot.svg" },
  unity: { src: "/runner-icons/unity.svg", invertDark: true },
  unreal: { src: "/runner-icons/unreal.svg", invertDark: true },
  love2d: { src: "/runner-icons/love2d.svg" },

  // Web3
  foundry: { src: "/runner-icons/solidity.svg", invertDark: true },
  hardhat: { src: "/runner-icons/hardhat.svg" },
  anchor: { src: "/runner-icons/solana.svg" },

  // Science & Data
  julia: { src: "/runner-icons/julia.svg" },
  r_lang: { src: "/runner-icons/r.svg" },
  mojo: { src: "/runner-icons/mojo.svg" },

  // Other Languages & Tools
  dotnet: { src: "/runner-icons/dotnet.svg" },
  php_composer: { src: "/runner-icons/composer.svg" },
  php_laravel: { src: "/runner-icons/laravel.svg" },
  php_symfony: { src: "/runner-icons/symfony.svg", invertDark: true },
  ruby_bundler: { src: "/lsp-icons/ruby.svg" },
  ruby_rails: { src: "/runner-icons/rails.svg" },
  ruby_pure: { src: "/lsp-icons/ruby.svg" },
  elixir_mix: { src: "/runner-icons/elixir.svg" },
  erlang_rebar3: { src: "/runner-icons/erlang.svg" },
  gleam: { src: "/runner-icons/gleam.svg" },
  haskell_cabal: { src: "/runner-icons/haskell.svg" },
  haskell_stack: { src: "/runner-icons/haskell.svg" },
  ocaml_dune: { src: "/runner-icons/ocaml.svg" },
  nim: { src: "/runner-icons/nim.svg" },
  crystal: { src: "/runner-icons/crystal.svg", invertDark: true },
  lua_pure: { src: "/lsp-icons/lua.svg" },
  shell_script: {
    src: "/lsp-icons/bash.svg",
    darkSrc: "/lsp-icons/bash-dark.svg",
  },
  docker: { src: "/runner-icons/docker.svg" },
};

function TargetIcon({
  type,
  isDark,
  highlighted = false,
}: {
  type: ProjectType;
  isDark: boolean;
  highlighted?: boolean;
}) {
  const spec = TARGET_ICONS[type];
  if (!spec) {
    return (
      <HugeiconsIcon
        icon={CommandLineIcon}
        size={15}
        strokeWidth={1.75}
        className={cn(
          "shrink-0",
          highlighted ? "text-white" : "text-muted-foreground",
        )}
      />
    );
  }
  const onDarkBg = isDark || highlighted;
  const src = onDarkBg && spec.darkSrc ? spec.darkSrc : spec.src;
  const invert = Boolean(onDarkBg && spec.invertDark);
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      className={cn("size-4 shrink-0 object-contain", invert && "invert")}
    />
  );
}

function isSameAsDefault(a: TemplateFields, b: TemplateFields): boolean {
  return (
    a.compileSh === b.compileSh &&
    a.compileBat === b.compileBat &&
    a.runSh === b.runSh &&
    a.runBat === b.runBat
  );
}

function ScriptEditorCard({
  icon,
  title,
  description,
  value,
  isModified,
  onChange,
  onReset,
}: {
  icon: typeof HammerIcon;
  title: string;
  description: string;
  value: string;
  isModified: boolean;
  onChange: (value: string) => void;
  onReset: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const lines = useMemo(() => value.split("\n"), [value]);
  const lineCount = Math.max(5, lines.length);

  const handleCopy = () => {
    void navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <section className="flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-xs transition-colors focus-within:border-ring/60">
      <div className="flex items-center justify-between gap-3 border-b border-border/60 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <HugeiconsIcon
            icon={icon}
            size={15}
            strokeWidth={1.75}
            className="shrink-0 text-muted-foreground"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="truncate text-[12.5px] font-medium leading-tight">
                {title}
              </h3>
              {isModified && (
                <span
                  className="size-1.5 shrink-0 rounded-full bg-amber-500"
                  title="Modified"
                />
              )}
            </div>
            <p className="truncate text-[10.5px] leading-tight text-muted-foreground mt-0.5">
              {description}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {isModified && (
            <button
              type="button"
              onClick={onReset}
              title="Reset to default"
              className="flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <HugeiconsIcon
                icon={ArrowReloadHorizontalIcon}
                size={13}
                strokeWidth={1.75}
              />
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            title="Copy script"
            className="flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <HugeiconsIcon
              icon={copied ? Tick02Icon : Copy01Icon}
              size={13}
              strokeWidth={1.75}
            />
          </button>
        </div>
      </div>

      <div className="bg-background/70 font-mono text-[12px] leading-[1.65]">
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={lineCount}
          wrap="off"
          spellCheck={false}
          className="block w-full resize-none overflow-x-auto whitespace-pre bg-transparent px-3.5 py-3 text-[12px] leading-[1.65] text-foreground outline-none placeholder:text-muted-foreground/40 [scrollbar-width:thin]"
        />
      </div>
    </section>
  );
}

export function RunnersSection() {
  const { t } = useTranslation();
  const { resolvedMode } = useTheme();
  const isDark = resolvedMode === "dark";
  const [selectedType, setSelectedType] = useState<ProjectType>("rust_cargo");
  const [platform, setPlatform] = useState<PlatformTab>(
    IS_WINDOWS ? "win" : "unix",
  );
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [hoveredValue, setHoveredValue] = useState<ProjectType | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const tauCodeTemplates = usePreferencesStore((s) => s.tauCodeTemplates);

  const allOptions = useMemo(
    () => PROJECT_GROUPS.flatMap((g) => g.options),
    [],
  );

  const currentOption = allOptions.find((opt) => opt.value === selectedType);
  const currentLabel = currentOption ? currentOption.label : selectedType;
  const currentGroup = PROJECT_GROUPS.find((g) =>
    g.options.some((o) => o.value === selectedType),
  )?.label;

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => searchInputRef.current?.focus(), 50);
      return () => clearTimeout(timer);
    }
    setSearch("");
    setHoveredValue(null);
  }, [open]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return PROJECT_GROUPS;
    return PROJECT_GROUPS.map((group) => {
      const groupMatches = group.label.toLowerCase().includes(q);
      const matchingOptions = group.options.filter(
        (opt) =>
          groupMatches ||
          opt.label.toLowerCase().includes(q) ||
          opt.value.toLowerCase().includes(q),
      );
      return { ...group, options: matchingOptions };
    }).filter((g) => g.options.length > 0);
  }, [search]);

  const defaultTemplate = useMemo(
    () => getTemplatesForProject(selectedType),
    [selectedType],
  );
  const currentTemplate = tauCodeTemplates[selectedType] || defaultTemplate;

  const isTargetCustomized = (type: ProjectType) => {
    const saved = tauCodeTemplates[type];
    if (!saved) return false;
    return !isSameAsDefault(saved, getTemplatesForProject(type));
  };

  const hasTargetChanges = isTargetCustomized(selectedType);

  const handleTemplateChange = (field: keyof TemplateFields, value: string) => {
    const updated: TemplateFields = {
      ...currentTemplate,
      [field]: value,
    };
    if (isSameAsDefault(updated, defaultTemplate)) {
      const next = { ...tauCodeTemplates };
      delete next[selectedType];
      void setTauCodeTemplates(next);
      return;
    }
    void setTauCodeTemplates({
      ...tauCodeTemplates,
      [selectedType]: updated,
    });
  };

  const handleResetTarget = () => {
    if (!tauCodeTemplates[selectedType]) return;
    const next = { ...tauCodeTemplates };
    delete next[selectedType];
    void setTauCodeTemplates(next);
  };

  const compileField: keyof TemplateFields =
    platform === "unix" ? "compileSh" : "compileBat";
  const runField: keyof TemplateFields =
    platform === "unix" ? "runSh" : "runBat";

  return (
    <div className="flex flex-col gap-5 pb-12">
      <SectionHeader
        title={t("settings.runners.title")}
        description={t("settings.runners.desc")}
      />

      <SettingRow
        title={
          <span className="flex items-center gap-1.5">
            {t("settings.runners.target")}
            {currentGroup && (
              <span className="text-[11px] font-normal text-muted-foreground">
                · {currentGroup}
              </span>
            )}
          </span>
        }
        description={t("settings.runners.targetDesc")}
        className="items-center"
      >
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              role="combobox"
              aria-expanded={open}
              className="flex h-8 min-w-[205px] cursor-pointer items-center justify-between gap-2 rounded-lg border border-border bg-background/70 px-3 text-[12px] whitespace-nowrap transition-colors outline-none hover:bg-accent/50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25"
            >
              <span className="flex min-w-0 items-center gap-2">
                <TargetIcon type={selectedType} isDark={isDark} />
                {hasTargetChanges && (
                  <span
                    className="size-1.5 shrink-0 rounded-full bg-amber-500"
                    title="Modified"
                  />
                )}
                <span className="truncate font-medium">{currentLabel}</span>
              </span>
              <HugeiconsIcon
                icon={UnfoldMoreIcon}
                strokeWidth={2}
                className="pointer-events-none size-3.5 shrink-0 text-muted-foreground"
              />
            </button>
          </PopoverTrigger>
          <PopoverContent
            className="w-[270px] gap-0 overflow-hidden rounded-[6px] border border-foreground/15 bg-popover p-0 text-popover-foreground shadow-[0_6px_20px_rgba(0,0,0,0.35)] ring-0 dark:border-white/15 dark:shadow-[0_8px_24px_rgba(0,0,0,0.6)]"
            align="end"
            sideOffset={4}
          >
            <div className="border-b border-border bg-popover p-1.5">
              <div className="relative flex items-center">
                <HugeiconsIcon
                  icon={Search01Icon}
                  size={13}
                  strokeWidth={2}
                  className="pointer-events-none absolute left-2 text-muted-foreground"
                />
                <input
                  ref={searchInputRef}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setOpen(false);
                    } else if (e.key === "Enter") {
                      const firstGroup = filteredGroups[0];
                      if (firstGroup && firstGroup.options[0]) {
                        setSelectedType(firstGroup.options[0].value);
                        setOpen(false);
                      }
                    }
                  }}
                  placeholder={t("settings.runners.searchTarget")}
                  className="h-7 w-full rounded-[4px] border border-border/80 bg-background/80 pr-7 pl-7 text-[12px] text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:border-[#0078d4]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      searchInputRef.current?.focus();
                    }}
                    className="absolute right-2 cursor-pointer text-muted-foreground hover:text-foreground"
                  >
                    <HugeiconsIcon icon={Cancel01Icon} size={13} />
                  </button>
                )}
              </div>
            </div>

            <ScrollArea className="max-h-[300px]">
              <div className="p-1" onMouseLeave={() => setHoveredValue(null)}>
                {filteredGroups.length === 0 ? (
                  <div className="py-6 text-center text-[12px] text-muted-foreground">
                    {t("settings.runners.noTargetFound")}
                  </div>
                ) : (
                  filteredGroups.map((group, groupIndex) => (
                    <div key={group.label}>
                      {groupIndex > 0 && (
                        <div className="-mx-1 my-1 h-px bg-border" />
                      )}
                      <div className="px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/75 select-none">
                        {group.label}
                      </div>
                      <div className="flex flex-col">
                        {group.options.map((pt) => {
                          const isSelected = pt.value === selectedType;
                          const isHighlighted = hoveredValue
                            ? hoveredValue === pt.value
                            : isSelected;
                          const isCustom = isTargetCustomized(pt.value);
                          return (
                            <button
                              key={pt.value}
                              type="button"
                              onMouseEnter={() => setHoveredValue(pt.value)}
                              onClick={() => {
                                setSelectedType(pt.value);
                                setOpen(false);
                              }}
                              className={cn(
                                "flex w-full cursor-default items-center justify-between rounded-[4px] px-2.5 py-[5px] text-left text-[12.5px] leading-4 font-normal outline-none select-none focus-visible:bg-[#0078d4] focus-visible:text-white",
                                isHighlighted
                                  ? "bg-[#0078d4] text-white"
                                  : "text-foreground",
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <TargetIcon
                                  type={pt.value}
                                  isDark={isDark}
                                  highlighted={isHighlighted}
                                />
                                <span className="truncate">{pt.label}</span>
                                {isCustom && (
                                  <span
                                    className="size-1.5 shrink-0 rounded-full bg-amber-500"
                                    title="Modified"
                                  />
                                )}
                              </span>
                              {isSelected && (
                                <HugeiconsIcon
                                  icon={Tick02Icon}
                                  size={13}
                                  strokeWidth={2}
                                  className="ml-2 shrink-0 text-current"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </ScrollArea>
          </PopoverContent>
        </Popover>
      </SettingRow>

      <div className="flex items-center justify-between gap-3 pt-1">
        <div
          role="tablist"
          aria-label="Target operating system"
          className="inline-flex items-center rounded-lg border border-border bg-card p-0.5 shadow-xs"
        >
          {(
            [
              { id: "unix", label: "macOS / Linux", ext: ".sh" },
              { id: "win", label: "Windows", ext: ".bat" },
            ] as const
          ).map((item) => {
            const active = platform === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPlatform(item.id)}
                className={cn(
                  "flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-3 text-[11.5px] font-medium transition-colors",
                  active
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span>{item.label}</span>
                <span className="font-mono text-[10px] opacity-60">
                  {item.ext}
                </span>
              </button>
            );
          })}
        </div>

        {hasTargetChanges && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleResetTarget}
            className="h-7 cursor-pointer gap-1.5 px-2.5 text-[11.5px] text-muted-foreground hover:text-foreground"
          >
            <HugeiconsIcon
              icon={ArrowReloadHorizontalIcon}
              size={13}
              strokeWidth={1.75}
            />
            <span>Reset</span>
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3.5">
        <ScriptEditorCard
          icon={HammerIcon}
          title={t("settings.runners.compilePhase")}
          description={t("settings.runners.compilePhaseDesc")}
          value={currentTemplate[compileField]}
          isModified={
            currentTemplate[compileField] !== defaultTemplate[compileField]
          }
          onChange={(v) => handleTemplateChange(compileField, v)}
          onReset={() =>
            handleTemplateChange(compileField, defaultTemplate[compileField])
          }
        />

        <ScriptEditorCard
          icon={PlayIcon}
          title={t("settings.runners.runPhase")}
          description={t("settings.runners.runPhaseDesc")}
          value={currentTemplate[runField]}
          isModified={currentTemplate[runField] !== defaultTemplate[runField]}
          onChange={(v) => handleTemplateChange(runField, v)}
          onReset={() =>
            handleTemplateChange(runField, defaultTemplate[runField])
          }
        />
      </div>
    </div>
  );
}
