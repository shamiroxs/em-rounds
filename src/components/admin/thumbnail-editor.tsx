"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { removeThumbnail, requestThumbnailUpload, saveThumbnail } from "@/app/admin/thumbnails/actions";
import { THUMB_BUCKET, checkThumbMeta, thumbnailUrl, type ThumbKind } from "@/lib/thumbnails";

export function ThumbnailEditor({
  kind,
  entityId,
  currentPath,
  canEdit,
}: {
  kind: ThumbKind;
  entityId: string;
  currentPath: string | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = thumbnailUrl(currentPath);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets the same file be chosen again
    if (!file) return;
    setError(null);
    const problem = checkThumbMeta(file.type, file.size);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      const target = await requestThumbnailUpload({ kind, entityId, mimeType: file.type, sizeBytes: file.size });
      if (!target.ok) {
        setError(target.error);
        return;
      }
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from(THUMB_BUCKET)
        .uploadToSignedUrl(target.path, target.token, file, { contentType: file.type });
      if (uploadError) {
        setError("The upload failed. Please check your connection and try again.");
        return;
      }
      const saved = await saveThumbnail({ kind, entityId, path: target.path });
      if (!saved.ok) {
        setError(saved.error);
        return;
      }
      toast.success("Thumbnail saved.");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function onRemove() {
    setError(null);
    setBusy(true);
    try {
      const result = await removeThumbnail({ kind, entityId });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Thumbnail removed.");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="thumb-preview">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="Current thumbnail" />
        ) : (
          <span>No thumbnail</span>
        )}
      </div>
      {error && <div className="error-box" role="alert" style={{ marginTop: "0.75rem" }}>{error}</div>}
      {canEdit ? (
        <>
          <p className="field-hint">Best at 16:9 (for example 1280×720). PNG, JPEG or WebP, up to 2 MB. Other shapes are cropped to fit.</p>
          <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={onPick} disabled={busy} aria-label="Choose thumbnail image" />
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem", marginTop: "0.75rem" }}>
            <button type="button" className="primary-button" disabled={busy} onClick={() => inputRef.current?.click()}>
              {busy ? "Working…" : url ? "Replace thumbnail" : "Upload thumbnail"}
            </button>
            {url && (
              <button type="button" className="secondary-button" disabled={busy} onClick={onRemove}>
                Remove
              </button>
            )}
          </div>
        </>
      ) : (
        <p className="muted-copy" style={{ marginTop: "0.75rem", fontSize: "0.9rem" }}>
          Only an administrator can change the thumbnail once this is published.
        </p>
      )}
    </div>
  );
}