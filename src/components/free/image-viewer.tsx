"use client";

import { useRef, useState, type ReactNode } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";

// In-app image viewer: fit-to-screen by default, with zoom. The image is shown from memory
// (a blob). `actions` are extra toolbar buttons (the download button), shown after fit-to-screen.
export function ImageViewer({
  src,
  title,
  onSwipe,
  actions,
}: {
  src: string;
  title: string;
  onSwipe?: (direction: -1 | 1) => void;
  actions?: ReactNode;
}) {
  const [zoom, setZoom] = useState(1);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  return (
    <div className="viewer-shell" role="group" aria-label={`Image viewer: ${title}`}>
      <div className="viewer-toolbar">
        <span className="viewer-spacer" />
        <button type="button" className="viewer-btn" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))}>
          <Minus size={18} aria-hidden />
        </button>
        <span className="viewer-zoom" aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" className="viewer-btn" aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom((z) => Math.min(4, +(z + 0.5).toFixed(1)))}>
          <Plus size={18} aria-hidden />
        </button>
        <button type="button" className="viewer-btn" aria-label="Fit to screen" onClick={() => setZoom(1)}>
          <Maximize2 size={16} aria-hidden />
        </button>
        {actions}
      </div>
      <div
        className="viewer-stage"
        onContextMenu={(e) => e.preventDefault()}
        onTouchStart={(e) => {
          touchStart.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
        }}
        onTouchEnd={(e) => {
          const start = touchStart.current;
          touchStart.current = null;
          if (!start || !onSwipe || zoom !== 1) return; // swipe only when not zoomed in
          const dx = e.changedTouches[0].clientX - start.x;
          const dy = e.changedTouches[0].clientY - start.y;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) onSwipe(dx < 0 ? 1 : -1);
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={title}
          draggable={false}
          className="viewer-image"
          style={{ width: `${zoom * 100}%`, maxWidth: zoom === 1 ? "100%" : "none" }}
        />
      </div>
    </div>
  );
}