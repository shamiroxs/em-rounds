"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, RotateCcw } from "lucide-react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { StethoscopeLoader } from "@/components/stethoscope-loader";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

// In-app PDF viewer (pdf.js). The file is held in memory and drawn on a canvas:
// there is no download button and no file URL in the page.
export function PdfViewer({
  data,
  title,
  actions,
}: {
  data: ArrayBuffer;
  title: string;
  actions?: ReactNode; // extra toolbar buttons (the download button)
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Load the document.
  useEffect(() => {
    let cancelled = false;
    let loaded: PDFDocumentProxy | null = null;
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString();
      loaded = await pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) }).promise;
      if (cancelled) {
        void loaded.destroy();
        return;
      }
      setDoc(loaded);
    })().catch(() => {
      if (!cancelled) setError("This document could not be displayed.");
    });
    return () => {
      cancelled = true;
      if (loaded) void loaded.destroy();
    };
  }, [data]);

  // Track the available width so the page always fits the screen.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  // Draw the current page.
  useEffect(() => {
    if (!doc || !canvasRef.current || width === 0) return;
    let cancelled = false;
    let task: RenderTask | null = null;
    (async () => {
      const pdfPage = await doc.getPage(page);
      if (cancelled) return;
      const base = pdfPage.getViewport({ scale: 1 });
      const scale = ((width - 2) / base.width) * zoom;
      const viewport = pdfPage.getViewport({ scale });
      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d");
      if (!canvas || !context) return;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      task = pdfPage.render({
        canvasContext: context,
        viewport,
        transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined,
      });
      await task.promise;
    })().catch((e: unknown) => {
      if ((e as { name?: string })?.name !== "RenderingCancelledException" && !cancelled) {
        setError("This page could not be displayed.");
      }
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, page, zoom, width]);

  const total = doc?.numPages ?? 0;
  const go = useCallback(
    (n: number) => setPage((p) => Math.min(Math.max(1, Number.isFinite(n) ? n : p), total || 1)),
    [total],
  );

  if (error) {
    return <div className="error-box" role="alert">{error}</div>;
  }

  return (
    <div
      className="viewer-shell"
      role="group"
      aria-label={`Document viewer: ${title}`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") go(page - 1);
        if (e.key === "ArrowRight") go(page + 1);
      }}
    >
      <div className="viewer-toolbar">
        <button type="button" className="viewer-btn" aria-label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)}>
          <ChevronLeft size={18} aria-hidden />
        </button>
        <label className="viewer-page">
          <span className="sr-only">Page number</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={total || 1}
            value={page}
            onChange={(e) => go(Number(e.target.value))}
            className="viewer-page-input"
          />
          <span aria-hidden>/ {total || "…"}</span>
        </label>
        <button type="button" className="viewer-btn" aria-label="Next page" disabled={!total || page >= total} onClick={() => go(page + 1)}>
          <ChevronRight size={18} aria-hidden />
        </button>
        <span className="viewer-spacer" />
        <button type="button" className="viewer-btn" aria-label="Zoom out" disabled={zoom <= MIN_ZOOM} onClick={() => setZoom((z) => Math.max(MIN_ZOOM, +(z - 0.25).toFixed(2)))}>
          <Minus size={18} aria-hidden />
        </button>
        <span className="viewer-zoom" aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" className="viewer-btn" aria-label="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={() => setZoom((z) => Math.min(MAX_ZOOM, +(z + 0.25).toFixed(2)))}>
          <Plus size={18} aria-hidden />
        </button>
        {actions}
        <button type="button" className="viewer-btn" aria-label="Fit to width" onClick={() => setZoom(1)}>
          <RotateCcw size={16} aria-hidden />
        </button>
      </div>

      <div ref={stageRef} className="viewer-stage" onContextMenu={(e) => e.preventDefault()}>
                {!doc && <StethoscopeLoader compact label="Opening document…" />}
        <canvas ref={canvasRef} className="viewer-canvas" style={{ display: doc ? "block" : "none" }} />
      </div>
    </div>
  );
}