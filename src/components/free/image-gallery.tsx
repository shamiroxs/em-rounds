"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ImageViewer } from "@/components/free/image-viewer";
import { DownloadButton } from "@/components/free/download-button";

// Slide-through gallery for an image resource (up to 15 images).
// Only the image on screen and its neighbours are loaded, each through a short-lived
// signed address that our server issues after checking access. Images are shown from
// memory. The toolbar Download button saves the whole resource (one image as is, several as a ZIP).

export function ImageGallery({
  endpoint,
  imageIds,
  title,
  downloadResourceId,
}: {
  endpoint: string; // e.g. /api/free-resources/<resourceId>/file
  imageIds: string[];
  title: string;
  downloadResourceId?: string; // shows the Download button (student pages only)
}) {
  const [index, setIndex] = useState(0);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const requested = useRef(new Set<string>());
  const blobUrls = useRef<string[]>([]);
  const total = imageIds.length;

  const load = useCallback(
    async (id: string) => {
      if (requested.current.has(id)) return;
      requested.current.add(id);
      try {
        const meta = await fetch(`${endpoint}?image=${encodeURIComponent(id)}`, { cache: "no-store" });
        if (!meta.ok) throw new Error("denied");
        const { url } = (await meta.json()) as { url?: string };
        if (!url) throw new Error("no url");
        const file = await fetch(url, { cache: "no-store" });
        if (!file.ok) throw new Error("file");
        const blobUrl = URL.createObjectURL(await file.blob());
        blobUrls.current.push(blobUrl);
        setUrls((prev) => ({ ...prev, [id]: blobUrl }));
        setFailed((prev) => ({ ...prev, [id]: false }));
      } catch {
        requested.current.delete(id);
        setFailed((prev) => ({ ...prev, [id]: true }));
      }
    },
    [endpoint],
  );

  useEffect(() => {
    for (const i of [index, index + 1, index - 1]) {
      const id = imageIds[i];
      if (id) void Promise.resolve().then(() => load(id));
    }
  }, [index, imageIds, load]);

  useEffect(() => {
    const requestedIds = requested.current;
    return () => {
      blobUrls.current.forEach((u) => URL.revokeObjectURL(u));
      blobUrls.current = [];
      requestedIds.clear();
    };
  }, []);

  const go = useCallback((n: number) => setIndex(Math.min(Math.max(0, n), total - 1)), [total]);

  if (total === 0) return <div className="error-box" role="status">This resource has no images yet.</div>;

  const currentId = imageIds[index];
  return (
    <div
      role="group"
      aria-roledescription="carousel"
      aria-label={`Image gallery: ${title}`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") go(index - 1);
        if (e.key === "ArrowRight") go(index + 1);
      }}
      style={{ outline: "none" }}
    >
      {urls[currentId] ? (
        <ImageViewer
          key={currentId}
          src={urls[currentId]}
          title={`${title} (image ${index + 1} of ${total})`}
          onSwipe={(d) => go(index + d)}
          onPrevious={() => go(index - 1)}
          onNext={() => go(index + 1)}
          canGoPrevious={index > 0}
          canGoNext={index < total - 1}
          actions={
            downloadResourceId ? (
              <DownloadButton
                resourceId={downloadResourceId}
                label={total > 1 ? `Download all ${total} images (ZIP)` : "Download image"}
              />
            ) : undefined
          }
        />
      ) : failed[currentId] ? (
        <div className="error-box" role="alert">
          This image could not be loaded.{" "}
          <button type="button" className="text-link" onClick={() => void load(currentId)}>Try again</button>
        </div>
      ) : (
        <div className="skeleton" style={{ height: "60vh" }} aria-busy="true" aria-label="Loading image" />
      )}

      {total > 1 && (
        <div className="gallery-nav">
          <button type="button" className="viewer-btn" aria-label="Previous image" disabled={index === 0} onClick={() => go(index - 1)}>
            <ChevronLeft size={18} aria-hidden />
          </button>
          <div className="gallery-dots" role="tablist" aria-label="Choose image">
            {imageIds.map((id, i) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Image ${i + 1} of ${total}`}
                className={`gallery-dot${i === index ? " is-active" : ""}`}
                onClick={() => go(i)}
              />
            ))}
          </div>
          <span className="viewer-zoom" aria-live="polite">{index + 1} / {total}</span>
          <button type="button" className="viewer-btn" aria-label="Next image" disabled={index === total - 1} onClick={() => go(index + 1)}>
            <ChevronRight size={18} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}