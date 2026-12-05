"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { DownloadButton } from "@/components/free/download-button";

const PdfViewer = dynamic(() => import("@/components/free/pdf-viewer").then((m) => m.PdfViewer), {
  ssr: false,
  loading: () => <div className="skeleton" style={{ height: "60vh" }} aria-busy="true" aria-label="Loading viewer" />,
});

// PDFs. 1) Asks OUR server for a short-lived signed address (the server checks the
// visitor may view it), 2) loads the file straight into memory, 3) shows it in the
// in-app viewer. The address expires after about a minute.
// (Images use <ImageGallery /> instead.)
export function SecureFileViewer({
  endpoint,
  title,
  downloadResourceId,
}: {
  endpoint: string;
  title: string;
  downloadResourceId?: string; // shows the Download button (student pages only)
}) {
  const [data, setData] = useState<ArrayBuffer | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const meta = await fetch(endpoint, { cache: "no-store" });
      if (!meta.ok) throw new Error("denied");
      const { url } = (await meta.json()) as { url?: string };
      if (!url) throw new Error("no url");
      const file = await fetch(url, { cache: "no-store" });
      if (!file.ok) throw new Error("file");
      const buffer = await file.arrayBuffer();
      if (!cancelled) setData(buffer);
    })().catch(() => {
      if (!cancelled) setError("This resource could not be loaded. Please refresh the page and try again.");
    });
    return () => {
      cancelled = true;
    };
  }, [endpoint]);

  if (error) return <div className="error-box" role="alert">{error}</div>;
  if (!data) return <div className="skeleton" style={{ height: "60vh" }} aria-busy="true" aria-label="Loading resource" />;
  return (
    <PdfViewer
      data={data}
      title={title}
      actions={downloadResourceId ? <DownloadButton resourceId={downloadResourceId} label="Download PDF" /> : undefined}
    />
  );
}