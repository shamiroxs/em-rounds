"use client";

import { useState } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";

// In-app image viewer: fit-to-screen by default, with zoom. No download button,
// and the image is shown from memory (a blob), not from a stored file address.
export function ImageViewer({ src, title }: { src: string; title: string }) {
  const [zoom, setZoom] = useState(1);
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
      </div>
      <div className="viewer-stage" onContextMenu={(e) => e.preventDefault()}>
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