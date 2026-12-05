"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { downloadResource } from "@/lib/download-resource";

// Downloads the whole resource: the file as it is, or a ZIP when it holds several images.
export function DownloadButton({
  resourceId,
  label = "Download",
  size,
}: {
  resourceId: string;
  label?: string;
  size?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");

  async function onClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    try {
      await downloadResource(resourceId, (done, total) => setProgress(total > 1 ? `${done}/${total}` : ""));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The download failed. Please try again.");
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  const text = busy && progress ? `${label} (preparing ${progress})` : label;
  return (
    <button
      type="button"
      className="viewer-btn"
      style={size ? { width: size, height: size } : undefined}
      aria-label={text}
      title={text}
      aria-busy={busy}
      disabled={busy}
      onClick={onClick}
    >
      {busy ? <Loader2 size={18} aria-hidden className="spin-icon" /> : <Download size={18} aria-hidden />}
    </button>
  );
}