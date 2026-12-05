// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import { cn } from "@/lib/utils";
import type { SpaceMeta } from "./lib/store";
import { accentFor, spaceInitial } from "./lib/spaceColor";
import { isSkillWorkspace } from "@/modules/antigravity/skillUtils";

type Size = "sm" | "md";

const SIZES: Record<Size, string> = {
  sm: "size-5 rounded-[5px] text-[10px]",
  md: "size-7 rounded-md text-[12px]",
};

type Props = {
  space: Pick<SpaceMeta, "name" | "color"> & { root?: string | null };
  size?: Size;
  active?: boolean;
  className?: string;
};

export function SpaceAvatar({ space, size = "sm", active, className }: Props) {
  if (isSkillWorkspace(space)) {
    return (
      <span
        aria-hidden
        className={cn(
          "flex shrink-0 items-center justify-center",
          SIZES[size],
          className,
        )}
      >
        <img
          src="/antigravity/antigravity.svg"
          alt="Skill"
          className={size === "md" ? "size-4 object-contain" : "size-3.5 object-contain"}
        />
      </span>
    );
  }

  const hasCustomColor =
    space.color != null && space.color >= 0;
  const accent = accentFor(space);
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center font-semibold leading-none select-none shadow-sm",
        SIZES[size],
        active
          ? hasCustomColor
            ? ""
            : "bg-foreground/[0.07] text-foreground ring-1 ring-inset ring-foreground/[0.05]"
          : "bg-foreground/[0.07] text-muted-foreground ring-1 ring-inset ring-foreground/[0.05]",
        className,
      )}
      style={
        active && hasCustomColor
          ? {
              color: accent,
              backgroundColor: `color-mix(in oklch, ${accent} 14%, transparent)`,
              boxShadow: `inset 0 0 0 1px color-mix(in oklch, ${accent} 20%, transparent)`,
            }
          : undefined
      }
    >
      {spaceInitial(space.name)}
    </span>
  );
}
