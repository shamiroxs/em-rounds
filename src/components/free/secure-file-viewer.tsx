"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import type { ResourceType } from "@/lib/free-resources";
import { ImageViewer } from "@/components/free/image-viewer";

const PdfViewer = dynamic(() => import("@/components/free/pdf-viewer").then((m) => m.PdfViewer), {
  ssr: false,
  loading: () => <div className="skeleton" style={{ height: "60vh" }} aria-busy="true" aria-label="Loading viewer" />,
});

type Loaded =
  | { kind: "pdf"; data: ArrayBuffer }
  | { kind: "image"; url: string };

// 1) Asks OUR server for a short-lived signed address (the server checks the
//    visitor may view it), 2) loads the file straight into memory, and 3) shows it
//    in the in-app viewer. The address expires after about a minute.
export function SecureFileViewer({
  endpoint,
  type,
  title,
}: {
  endpoint: string;
  type: Exclude<ResourceType, "url">;
  title: string;
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    (async () => {
      const meta = await fetch(endpoint, { cache: "no-store" });
      if (!meta.ok) throw new Error("denied");
      const { url } = (await meta.json()) as { url?: string };
      if (!url) throw new Error("no url");
      const file = await fetch(url, { cache: "no-store" });
      if (!file.ok) throw new Error("file");
      if (type === "pdf") {
        const data = await file.arrayBuffer();
        if (!cancelled) setLoaded({ kind: "pdf", data });
      } else {
        objectUrl = URL.createObjectURL(await file.blob());
        if (!cancelled) setLoaded({ kind: "image", url: objectUrl });
      }
    })().catch(() => {
      if (!cancelled) setError("This resource could not be loaded. Please refresh the page and try again.");
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [endpoint, type]);

  if (error) return <div className="error-box" role="alert">{error}</div>;
  if (!loaded) return <div className="skeleton" style={{ height: "60vh" }} aria-busy="true" aria-label="Loading resource" />;
  return loaded.kind === "pdf" ? (
    <PdfViewer data={loaded.data} title={title} />
  ) : (
    <ImageViewer src={loaded.url} title={title} />
  );
}