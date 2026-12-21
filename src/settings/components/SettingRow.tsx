// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

type Props = {
  icon?: ReactNode;
  title: ReactNode;
  description?: string;
  children: React.ReactNode;
  className?: string;
};

export function SettingRow({
  icon,
  title,
  description,
  children,
  className,
}: Props) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-4 rounded-lg border border-border bg-card px-3 py-2.5 shadow-xs",
        icon && "items-center",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {icon ? <div className="shrink-0">{icon}</div> : null}
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-[12.5px] font-medium">{title}</span>
          {description ? (
            <span className="text-[10.5px] leading-relaxed text-muted-foreground">
              {description}
            </span>
          ) : null}
        </div>
      </div>
      <div className="flex shrink-0 items-center">{children}</div>
    </div>
  );
}
