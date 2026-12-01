"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { addResourceImages, moveResourceImage, removeResourceImage } from "@/app/admin/free-resources/image-actions";
import { uploadImageFiles } from "@/components/admin/free-resources/upload-images";
import { FILE_RULES, MAX_GALLERY_IMAGES, formatBytes } from "@/lib/free-resources";

type Image = { id: string; file_size_bytes: number };

// Admin tool on the resource page: add, reorder and remove the images of a gallery.
export function ImageManager({
  resourceId,
  courseId,
  subjectId,
  images,
  canEdit,
}: {
  resourceId: string;
  courseId: string;
  subjectId: string | null;
  images: Image[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [uploading, setUploading] = useState<string | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const remaining = MAX_GALLERY_IMAGES - images.length;

  async function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    if (files.length > remaining) {
      toast.error(`You can add ${remaining} more image${remaining === 1 ? "" : "s"} (maximum ${MAX_GALLERY_IMAGES}).`);
      return;
    }
    setUploading("Uploading…");
    const uploaded = await uploadImageFiles(courseId, subjectId, files, (d, t) => setUploading(`Uploading ${Math.min(d + 1, t)} of ${t}…`));
    if (!uploaded.ok) {
      setUploading(null);
      toast.error(uploaded.error);
      return;
    }
    setUploading("Checking files…");
    const saved = await addResourceImages(resourceId, uploaded.paths);
    setUploading(null);
    if (saved.ok) {
      toast.success("Images added.");
      router.refresh();
    } else {
      toast.error(saved.error);
    }
  }

  function move(id: string, direction: "up" | "down") {
    startTransition(async () => {
      const r = await moveResourceImage(resourceId, id, direction);
      if (!r.ok) toast.error(r.error);
      router.refresh();
    });
  }

  function confirmRemove() {
    const id = removeId;
    if (!id) return;
    startTransition(async () => {
      const r = await removeResourceImage(resourceId, id);
      if (r.ok) {
        toast.success("Image removed.");
        router.refresh();
      } else {
        toast.error(r.error);
      }
      setRemoveId(null);
    });
  }

  const small = { width: "2.25rem", height: "2.25rem" } as const;
  return (
    <div>
      <p className="muted-copy" style={{ marginBottom: "0.8rem", fontSize: "0.92rem" }}>
        {images.length} of {MAX_GALLERY_IMAGES} images. Students slide through them in this order.
      </p>
      <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "0.5rem" }}>
        {images.map((img, i) => (
          <li key={img.id} style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
            <span style={{ fontWeight: 600, minWidth: "5rem" }}>Image {i + 1}</span>
            <span className="muted-copy" style={{ fontSize: "0.85rem" }}>{formatBytes(img.file_size_bytes)}</span>
            {canEdit && (
              <span style={{ display: "flex", gap: "0.35rem", marginLeft: "auto" }}>
                <button type="button" className="admin-icon-btn" style={small} aria-label={`Move image ${i + 1} up`} disabled={busy || i === 0} onClick={() => move(img.id, "up")}>
                  <ChevronUp size={18} aria-hidden />
                </button>
                <button type="button" className="admin-icon-btn" style={small} aria-label={`Move image ${i + 1} down`} disabled={busy || i === images.length - 1} onClick={() => move(img.id, "down")}>
                  <ChevronDown size={18} aria-hidden />
                </button>
                <button type="button" className="admin-icon-btn" style={small} aria-label={`Remove image ${i + 1}`} disabled={busy || images.length <= 1} onClick={() => setRemoveId(img.id)}>
                  <Trash2 size={18} aria-hidden />
                </button>
              </span>
            )}
          </li>
        ))}
      </ol>

      {canEdit && (
        <div style={{ marginTop: "1rem" }}>
          <label className="field-label" htmlFor="add-images">Add images</label>
          <input
            id="add-images"
            type="file"
            multiple
            className="field-input"
            accept="image/png,image/jpeg,image/webp"
            disabled={!!uploading || busy || remaining <= 0}
            onChange={onFiles}
          />
          <p className="field-hint" role="status">
            {uploading ?? (remaining > 0 ? `You can add ${remaining} more. ${FILE_RULES.image.label}.` : "The gallery is full.")}
          </p>
        </div>
      )}

      <ConfirmDialog
        open={removeId !== null}
        title="Remove this image?"
        description="The image and its file are permanently removed from the gallery."
        confirmLabel="Remove"
        destructive
        busy={busy}
        onConfirm={confirmRemove}
        onCancel={() => setRemoveId(null)}
      />
    </div>
  );
}