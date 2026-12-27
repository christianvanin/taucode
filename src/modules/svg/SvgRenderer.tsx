// Copyright (c) 2026 christianvanin
// Licensed under the GNU GPLv3 (see LICENSE).

import { cn } from "@/lib/utils";
import { useTheme } from "@/modules/theme";
import {
  ArrowReloadHorizontalIcon,
  MinusSignIcon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Panzoom, { type PanzoomObject } from "@panzoom/panzoom";
import DOMPurify from "dompurify";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type GridTheme = "light" | "dark";

type Props = {
  content: string;
};

type ViewBox = { x: number; y: number; w: number; h: number };

type CropLayer = {
  url: string;
  left: number;
  top: number;
  width: number;
  height: number;
  pixelW: number;
  pixelH: number;
  ready: boolean;
};

// Above this size DOMPurify's full XML DOM parse noticeably blocks the main thread.
// Rendering via <img src="blob:..."> natively disables scripts, event handlers,
// foreignObject interactivity, and external resource fetches in Chromium/WebView2.
const DOMPURIFY_MAX_BYTES = 256 * 1024;
const DEEP_ZOOM_THRESHOLD = 1.8;
const CROP_IDLE_MS = 320;
const CROP_MAX_PX = 2560;

function extractSvgSize(svgText: string): { width: number; height: number } | null {
  try {
    const svgTagMatch = svgText.match(/<svg\b([^>]*)>/i);
    if (!svgTagMatch) return null;
    const attrs = svgTagMatch[1];

    let width: number | null = null;
    let height: number | null = null;

    const wMatch = attrs.match(/\bwidth=["']([^"']+)["']/i);
    const hMatch = attrs.match(/\bheight=["']([^"']+)["']/i);
    const vbMatch = attrs.match(/\bviewBox=["']([^"']+)["']/i);

    if (wMatch && !wMatch[1].includes("%")) {
      const parsed = parseFloat(wMatch[1]);
      if (!isNaN(parsed) && parsed > 0) width = parsed;
    }
    if (hMatch && !hMatch[1].includes("%")) {
      const parsed = parseFloat(hMatch[1]);
      if (!isNaN(parsed) && parsed > 0) height = parsed;
    }

    if (vbMatch) {
      const parts = vbMatch[1].trim().split(/[\s,]+/).map(parseFloat);
      if (parts.length === 4 && !isNaN(parts[2]) && !isNaN(parts[3])) {
        if (width === null) width = parts[2];
        if (height === null) height = parts[3];
      }
    }

    if (width !== null && height !== null) {
      return { width: Math.round(width), height: Math.round(height) };
    }
    return null;
  } catch {
    return null;
  }
}

function extractSvgViewBox(
  svgText: string,
  fallback: { width: number; height: number } | null,
): ViewBox | null {
  try {
    const svgTagMatch = svgText.match(/<svg\b([^>]*)>/i);
    if (svgTagMatch) {
      const vbMatch = svgTagMatch[1].match(/\bviewBox=["']([^"']+)["']/i);
      if (vbMatch) {
        const parts = vbMatch[1].trim().split(/[\s,]+/).map(parseFloat);
        if (parts.length === 4 && parts.every((n) => Number.isFinite(n)) && parts[2] > 0 && parts[3] > 0) {
          return { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
        }
      }
    }
    if (fallback && fallback.width > 0 && fallback.height > 0) {
      return { x: 0, y: 0, w: fallback.width, h: fallback.height };
    }
    return null;
  } catch {
    return null;
  }
}

function fastStripUnsafeSvg(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "")
    .replace(/(?:href|xlink:href)\s*=\s*["']\s*javascript:[^"']*["']/gi, "");
}

function ensureSvgXmlns(svg: string): string {
  if (!/<svg\b/i.test(svg)) return svg;
  return svg.replace(/<svg\b([^>]*)>/i, (full, attrs: string) =>
    /\bxmlns\s*=/i.test(attrs)
      ? full
      : `<svg xmlns="http://www.w3.org/2000/svg"${attrs}>`,
  );
}

function rewriteSvgViewport(svg: string, vb: ViewBox, pxW: number, pxH: number): string {
  return svg.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    const cleaned = attrs.replace(
      /\s+(?:width|height|viewBox|preserveAspectRatio)=["'][^"']*["']/gi,
      "",
    );
    const vbStr = `${vb.x.toFixed(3)} ${vb.y.toFixed(3)} ${vb.w.toFixed(3)} ${vb.h.toFixed(3)}`;
    return `<svg${cleaned} width="${pxW}" height="${pxH}" viewBox="${vbStr}" preserveAspectRatio="none">`;
  });
}

export function SvgRenderer({ content }: Props) {
  const { resolvedMode } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const panzoomRef = useRef<HTMLDivElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const panzoomInstanceRef = useRef<PanzoomObject | null>(null);
  const scaleLabelRef = useRef<HTMLButtonElement | null>(null);
  const cropTimerRef = useRef<number | null>(null);
  const activeCropUrlRef = useRef<string | null>(null);
  const pendingCropUrlRef = useRef<string | null>(null);

  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(() =>
    extractSvgSize(content),
  );
  const [cropLayer, setCropLayer] = useState<CropLayer | null>(null);
  const [pendingCrop, setPendingCrop] = useState<CropLayer | null>(null);
  const [gridTheme, setGridTheme] = useState<GridTheme>(
    () => (resolvedMode === "light" ? "light" : "dark"),
  );

  const updateScaleLabel = useCallback((s: number) => {
    if (scaleLabelRef.current) {
      scaleLabelRef.current.textContent = `${Math.round(s * 100)}%`;
    }
  }, []);

  useEffect(() => {
    const extracted = extractSvgSize(content);
    setDimensions(extracted);
    setCropLayer((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
    setPendingCrop((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, [content]);

  // Sanitize SVG safely without stalling the main thread on huge vector exports.
  const sanitizedSvg = useMemo(() => {
    try {
      const trimmed = content.trim();
      if (!trimmed || !/<svg\b/i.test(trimmed)) return "";
      if (trimmed.length > DOMPURIFY_MAX_BYTES) {
        return ensureSvgXmlns(fastStripUnsafeSvg(trimmed));
      }
      const purify =
        typeof window !== "undefined"
          ? typeof (DOMPurify as unknown as { sanitize?: unknown }).sanitize ===
            "function"
            ? DOMPurify
            : typeof DOMPurify === "function"
              ? (DOMPurify as unknown as (w: Window) => typeof DOMPurify)(window)
              : DOMPurify
          : null;

      if (purify && typeof purify.sanitize === "function") {
        const clean = purify.sanitize(trimmed, {
          USE_PROFILES: { svg: true, svgFilters: true },
          ADD_TAGS: ["use"],
          FORBID_TAGS: ["script", "iframe", "object", "embed", "foreignObject"],
          FORBID_ATTR: [
            "onerror",
            "onload",
            "onclick",
            "onmouseover",
            "onmouseout",
            "onfocus",
            "onblur",
            "onmouseenter",
            "onmouseleave",
          ],
        });
        return ensureSvgXmlns(clean);
      }

      return ensureSvgXmlns(fastStripUnsafeSvg(trimmed));
    } catch {
      return "";
    }
  }, [content]);

  const baseViewBox = useMemo(
    () => extractSvgViewBox(sanitizedSvg, dimensions),
    [sanitizedSvg, dimensions],
  );

  // Base full-image Blob URL — fast 60 FPS GPU layer for overview & active pan/zoom.
  const [svgBlobUrl, setSvgBlobUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!sanitizedSvg) {
      setSvgBlobUrl(null);
      return;
    }
    const blob = new Blob([sanitizedSvg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    setSvgBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [sanitizedSvg]);

  // Revoke any active/pending crop Blob URLs on unmount.
  useEffect(() => {
    return () => {
      if (cropTimerRef.current !== null) window.clearTimeout(cropTimerRef.current);
      if (activeCropUrlRef.current) URL.revokeObjectURL(activeCropUrlRef.current);
      if (pendingCropUrlRef.current) URL.revokeObjectURL(pendingCropUrlRef.current);
    };
  }, []);

  const clearCrop = useCallback(() => {
    if (pendingCropUrlRef.current) {
      URL.revokeObjectURL(pendingCropUrlRef.current);
      pendingCropUrlRef.current = null;
      setPendingCrop(null);
    }
    if (activeCropUrlRef.current) {
      URL.revokeObjectURL(activeCropUrlRef.current);
      activeCropUrlRef.current = null;
      setCropLayer(null);
    }
  }, []);

  // When zoomed deep (> 1.8x) and idle for 320ms, slice ONLY the visible viewport
  // into a fresh SVG viewBox at exact screen pixel resolution (capped at 2560px).
  // This gives infinite mathematical vector sharpness even at 1500%-4000% zoom
  // while keeping memory tiny (~4-16 MB) and active pan/zoom locked at 60 FPS!
  const scheduleDeepZoomTile = useCallback(
    (zoomScale: number) => {
      if (cropTimerRef.current !== null) {
        window.clearTimeout(cropTimerRef.current);
        cropTimerRef.current = null;
      }
      if (zoomScale <= DEEP_ZOOM_THRESHOLD) {
        clearCrop();
        return;
      }
      cropTimerRef.current = window.setTimeout(() => {
        cropTimerRef.current = null;
        const container = containerRef.current;
        const wrapper = wrapperRef.current;
        if (!container || !wrapper || !sanitizedSvg || !baseViewBox || !dimensions) return;

        const wRect = wrapper.getBoundingClientRect();
        const cRect = container.getBoundingClientRect();
        if (wRect.width <= 0 || wRect.height <= 0 || cRect.width <= 0 || cRect.height <= 0) return;

        const sx0 = Math.max(wRect.left, cRect.left);
        const sy0 = Math.max(wRect.top, cRect.top);
        const sx1 = Math.min(wRect.right, cRect.right);
        const sy1 = Math.min(wRect.bottom, cRect.bottom);
        if (sx1 <= sx0 || sy1 <= sy0) return;

        const fx0 = Math.max(0, Math.min(1, (sx0 - wRect.left) / wRect.width));
        const fy0 = Math.max(0, Math.min(1, (sy0 - wRect.top) / wRect.height));
        const fx1 = Math.max(0, Math.min(1, (sx1 - wRect.left) / wRect.width));
        const fy1 = Math.max(0, Math.min(1, (sy1 - wRect.top) / wRect.height));
        if (fx1 - fx0 < 0.0005 || fy1 - fy0 < 0.0005) return;

        const cropVb: ViewBox = {
          x: baseViewBox.x + fx0 * baseViewBox.w,
          y: baseViewBox.y + fy0 * baseViewBox.h,
          w: (fx1 - fx0) * baseViewBox.w,
          h: (fy1 - fy0) * baseViewBox.h,
        };

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        let pxW = Math.max(1, Math.round((sx1 - sx0) * dpr));
        let pxH = Math.max(1, Math.round((sy1 - sy0) * dpr));
        const maxSide = Math.max(pxW, pxH);
        if (maxSide > CROP_MAX_PX) {
          const k = CROP_MAX_PX / maxSide;
          pxW = Math.max(1, Math.round(pxW * k));
          pxH = Math.max(1, Math.round(pxH * k));
        }

        const croppedSvg = rewriteSvgViewport(sanitizedSvg, cropVb, pxW, pxH);
        const blob = new Blob([croppedSvg], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(blob);

        if (pendingCropUrlRef.current) {
          URL.revokeObjectURL(pendingCropUrlRef.current);
        }
        pendingCropUrlRef.current = url;
        // Convert viewport rect pixels into container's local CSS pixels so
        // global CSS `zoom` (e.g. `--app-zoom: 0.9`) never shrinks or offsets the tile.
        const cssScaleX = container.clientWidth > 0 ? container.clientWidth / cRect.width : 1;
        const cssScaleY = container.clientHeight > 0 ? container.clientHeight / cRect.height : 1;
        setPendingCrop({
          url,
          left: (sx0 - cRect.left) * cssScaleX,
          top: (sy0 - cRect.top) * cssScaleY,
          width: (sx1 - sx0) * cssScaleX,
          height: (sy1 - sy0) * cssScaleY,
          pixelW: pxW,
          pixelH: pxH,
          ready: false,
        });
      }, CROP_IDLE_MS);
    },
    [sanitizedSvg, baseViewBox, dimensions, clearCrop],
  );

  const handlePendingCropRef = useCallback(
    (el: HTMLImageElement | null) => {
      if (!el || !pendingCrop) return;
      const candidate = pendingCrop;
      let cancelled = false;
      const commit = () => {
        if (cancelled) return;
        if (pendingCropUrlRef.current !== candidate.url) return;
        pendingCropUrlRef.current = null;
        if (activeCropUrlRef.current && activeCropUrlRef.current !== candidate.url) {
          URL.revokeObjectURL(activeCropUrlRef.current);
        }
        activeCropUrlRef.current = candidate.url;
        setCropLayer({ ...candidate, ready: true });
        setPendingCrop(null);
      };
      if (typeof el.decode === "function") {
        el.decode().then(commit, () => {
          if (cancelled) return;
          if (pendingCropUrlRef.current === candidate.url) {
            URL.revokeObjectURL(candidate.url);
            pendingCropUrlRef.current = null;
            setPendingCrop(null);
          }
        });
      } else {
        el.onload = commit;
      }
      return () => {
        cancelled = true;
      };
    },
    [pendingCrop],
  );

  const computeFitScale = useCallback(() => {
    const container = containerRef.current;
    if (!container) return 1;

    const cw = container.clientWidth;
    const ch = container.clientHeight;
    if (cw <= 0 || ch <= 0) return 1;

    let sw = dimensions?.width ?? 0;
    let sh = dimensions?.height ?? 0;
    if ((sw <= 0 || sh <= 0) && imgRef.current) {
      sw = imgRef.current.naturalWidth || imgRef.current.clientWidth || 0;
      sh = imgRef.current.naturalHeight || imgRef.current.clientHeight || 0;
    }
    if (sw <= 0 || sh <= 0) return 1;

    const padding = 64;
    const availW = Math.max(64, cw - padding);
    const availH = Math.max(64, ch - padding);
    const fit = Math.min(availW / sw, availH / sh, 1);
    return Math.max(0.05, Math.min(40, fit));
  }, [dimensions]);

  const fitToViewport = useCallback(
    (animate = false) => {
      const pz = panzoomInstanceRef.current;
      if (!pz) return;
      const targetScale = computeFitScale();
      pz.reset({ animate: false });
      if (targetScale !== 1) {
        pz.zoom(targetScale, { animate });
      }
      updateScaleLabel(targetScale);
      if (targetScale <= DEEP_ZOOM_THRESHOLD) clearCrop();
    },
    [computeFitScale, updateScaleLabel, clearCrop],
  );

  // Initialize Panzoom (direct DOM readout updates avoid React re-renders during drag/zoom).
  useEffect(() => {
    const target = panzoomRef.current;
    const container = containerRef.current;
    if (!target || !container) return;

    const pz = Panzoom(target, {
      maxScale: 40,
      minScale: 0.05,
      cursor: "grab",
      canvas: true,
    });
    panzoomInstanceRef.current = pz;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      pz.zoomWithWheel(e);
    };

    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<{ scale: number }>).detail;
      if (detail && typeof detail.scale === "number") {
        updateScaleLabel(detail.scale);
        // Hide the previous 1:1 screen-space tile immediately while moving/zooming
        // so the base GPU layer transforms smoothly with zero misalignment.
        if (activeCropUrlRef.current) clearCrop();
        scheduleDeepZoomTile(detail.scale);
      }
    };

    container.addEventListener("wheel", onWheel, { passive: false });
    target.addEventListener("panzoomchange", onChange);

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (activeCropUrlRef.current) clearCrop();
            scheduleDeepZoomTile(pz.getScale());
          })
        : null;
    if (ro) ro.observe(container);

    return () => {
      if (ro) ro.disconnect();
      container.removeEventListener("wheel", onWheel);
      target.removeEventListener("panzoomchange", onChange);
      pz.destroy();
      panzoomInstanceRef.current = null;
    };
  }, [updateScaleLabel, scheduleDeepZoomTile, clearCrop]);

  // Auto-fit SVGs on open / content change / layout.
  useEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        fitToViewport(false);
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [svgBlobUrl, fitToViewport]);

  const handleImgLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      const img = e.currentTarget;
      if (!dimensions && img.naturalWidth > 0 && img.naturalHeight > 0) {
        setDimensions({
          width: Math.round(img.naturalWidth),
          height: Math.round(img.naturalHeight),
        });
      }
      fitToViewport(false);
    },
    [dimensions, fitToViewport],
  );

  const handleZoomIn = useCallback(() => {
    panzoomInstanceRef.current?.zoomIn();
  }, []);

  const handleZoomOut = useCallback(() => {
    panzoomInstanceRef.current?.zoomOut();
  }, []);

  const handleReset = useCallback(() => {
    fitToViewport(true);
  }, [fitToViewport]);

  const handleActualSize = useCallback(() => {
    panzoomInstanceRef.current?.reset({ animate: true });
    updateScaleLabel(1);
    clearCrop();
  }, [updateScaleLabel, clearCrop]);

  const toggleGridTheme = useCallback(() => {
    setGridTheme((curr) => (curr === "light" ? "dark" : "light"));
  }, []);

  return (
    <div className="relative h-full w-full select-none overflow-hidden">
      {/* Background canvas viewport covering the whole tab with permanent grid */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: canvas double click resets panzoom */}
      <div
        ref={containerRef}
        onDoubleClick={handleReset}
        className={cn(
          "relative flex h-full w-full items-center justify-center overflow-hidden transition-colors",
          gridTheme === "light"
            ? "svg-checkerboard-light"
            : "svg-checkerboard-dark",
        )}
      >
        {/* Panzoom target — pure GPU transforms while dragging/spam-zooming */}
        <div
          ref={panzoomRef}
          className="flex items-center justify-center p-12 will-change-transform active:cursor-grabbing"
        >
          {svgBlobUrl ? (
            <div className="relative flex items-center justify-center">
              <div
                ref={wrapperRef}
                className="relative flex items-center justify-center overflow-hidden"
                style={{
                  width: dimensions ? `${dimensions.width}px` : undefined,
                  height: dimensions ? `${dimensions.height}px` : undefined,
                }}
              >
                {dimensions && (
                  <div className="pointer-events-none absolute inset-0 z-20 border-2 border-dashed border-red-500" />
                )}
                <img
                  ref={imgRef}
                  src={svgBlobUrl}
                  alt="SVG preview"
                  decoding="async"
                  draggable={false}
                  onLoad={handleImgLoad}
                  className="size-full shrink-0 select-none object-contain"
                  style={{ opacity: cropLayer?.ready ? 0 : 1 }}
                />
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-border/60 bg-card p-6 text-center text-xs text-muted-foreground shadow-sm">
              Empty or invalid SVG content.
            </div>
          )}
        </div>

        {/* 1:1 screen-space crisp vector overlay (OUTSIDE panzoom transform!) */}
        {cropLayer && cropLayer.ready && (
          <img
            src={cropLayer.url}
            alt=""
            aria-hidden="true"
            decoding="async"
            draggable={false}
            className="pointer-events-none absolute z-[5] max-h-none max-w-none select-none"
            style={{
              left: `${cropLayer.left}px`,
              top: `${cropLayer.top}px`,
              width: `${cropLayer.width}px`,
              height: `${cropLayer.height}px`,
            }}
          />
        )}
        {pendingCrop && (
          <img
            ref={handlePendingCropRef}
            src={pendingCrop.url}
            alt=""
            aria-hidden="true"
            decoding="async"
            draggable={false}
            className="pointer-events-none absolute max-h-none max-w-none opacity-0"
            style={{
              left: `${pendingCrop.left}px`,
              top: `${pendingCrop.top}px`,
              width: `${pendingCrop.width}px`,
              height: `${pendingCrop.height}px`,
            }}
          />
        )}
      </div>

      {/* Floating Toolbar */}
      <div className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-1 rounded-lg border border-border/60 bg-card/95 p-1 text-[11px] shadow-lg">
        <button
          type="button"
          onClick={toggleGridTheme}
          title={`Grid Theme: ${gridTheme} (Click to switch)`}
          className="flex h-6 items-center gap-1 rounded px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <span className="capitalize">{gridTheme}</span>
        </button>

        <div className="h-4 w-px bg-border/50" />

        <button
          type="button"
          onClick={handleZoomOut}
          title="Zoom out (Mouse wheel down)"
          className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <HugeiconsIcon icon={MinusSignIcon} size={13} strokeWidth={2} />
        </button>

        <button
          ref={scaleLabelRef}
          type="button"
          onClick={handleActualSize}
          title="Reset Zoom to 100%"
          className="min-w-[42px] px-1 text-center font-mono text-[11px] font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          100%
        </button>

        <button
          type="button"
          onClick={handleZoomIn}
          title="Zoom in (Mouse wheel up)"
          className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <HugeiconsIcon icon={PlusSignIcon} size={13} strokeWidth={2} />
        </button>

        <div className="h-4 w-px bg-border/50" />

        <button
          type="button"
          onClick={handleReset}
          title="Reset View"
          className="flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <HugeiconsIcon
            icon={ArrowReloadHorizontalIcon}
            size={13}
            strokeWidth={2}
          />
        </button>
      </div>
    </div>
  );
}
