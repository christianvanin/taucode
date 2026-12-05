// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import { lazy, Suspense } from "react";
import type { ComponentProps } from "react";
import type { GitHistoryStack as GitHistoryStackType } from "./GitHistoryStack";

const GitHistoryStackInner = lazy(() =>
  import("./GitHistoryStack").then((m) => ({ default: m.GitHistoryStack })),
);

type Props = ComponentProps<typeof GitHistoryStackType>;

export function GitHistoryStack(props: Props) {
  return (
    <Suspense fallback={null}>
      <GitHistoryStackInner {...props} />
    </Suspense>
  );
}
