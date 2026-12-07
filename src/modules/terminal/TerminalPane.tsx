// Copyright 2026 Crynta
// Modified in 2026 by christianvanin

import { TauWatermark } from "@/components/icons/TerminalTauIcon";
import { useTheme } from "@/modules/theme";
import type { SearchAddon } from "@xterm/addon-search";
import {
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import {
  useTerminalSession,
} from "./lib/useTerminalSession";

export type TerminalPaneHandle = {
  write: (data: string) => void;
  focus: () => void;
  getBuffer: (maxLines?: number) => string | null;
  getSelection: () => string | null;
};

type Props = {
  /** Stable identifier for this leaf (passed back through callbacks). */
  leafId: number;
  /** Tab containing this pane is on screen. */
  visible: boolean;
  /** This leaf is the active pane within its tab — receives auto-focus. */
  focused?: boolean;
  initialCwd?: string;
  onSearchReady?: (leafId: number, addon: SearchAddon) => void;
  onExit?: (leafId: number, code: number) => void;
  onCwd?: (leafId: number, cwd: string) => void;
};

export const TerminalPane = memo(
  forwardRef<TerminalPaneHandle, Props>(function TerminalPane(
    {
      leafId,
      visible,
      focused = true,
      initialCwd,
      onSearchReady,
      onExit,
      onCwd,
    },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement>(null);
    const { resolvedMode } = useTheme();

    const session = useTerminalSession({
      leafId,
      container: containerRef,
      visible,
      focused,
      initialCwd,
      onSearchReady: (a) => onSearchReady?.(leafId, a),
      onExit: (c) => onExit?.(leafId, c),
      onCwd: (c) => onCwd?.(leafId, c),
    });

    useEffect(() => {
      // Defer one frame so CSS-variable token resolution sees the new class.
      const id = requestAnimationFrame(() => session.applyTheme());
      const onThemeVars = () => {
        requestAnimationFrame(() => session.applyTheme());
      };
      window.addEventListener("taucode:theme-vars-changed", onThemeVars);
      return () => {
        cancelAnimationFrame(id);
        window.removeEventListener("taucode:theme-vars-changed", onThemeVars);
      };
    }, [resolvedMode, session]);

    useImperativeHandle(
      ref,
      () => ({
        write: (data: string) => session.write(data),
        focus: () => session.focus(),
        getBuffer: (max?: number) => session.getBuffer(max),
        getSelection: () => session.getSelection(),
      }),
      [session],
    );

    const hideStyle = {
      visibility: visible ? ("visible" as const) : ("hidden" as const),
      pointerEvents: visible ? ("auto" as const) : ("none" as const),
    };


    return (
      <div
        className="relative h-full w-full overflow-hidden"
        style={hideStyle}
        onClick={() => session.focus()}
      >
        <div
          ref={containerRef}
          className="zoom-exempt relative z-0 h-full w-full"
        />
        {/* Greek Tau (τ) character watermark in the center of the terminal */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 z-10 flex select-none items-center justify-center overflow-hidden"
        >
          <TauWatermark />
        </div>
      </div>
    );
  }),
);
