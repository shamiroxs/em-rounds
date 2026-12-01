"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  createFileResource,
  createUrlResource,
  requestUploadTarget,
  updateResource,
} from "@/app/admin/free-resources/actions";
import { createImageResource } from "@/app/admin/free-resources/image-actions";
import { uploadImageFiles } from "@/components/admin/free-resources/upload-images";
import { FILE_RULES, FREE_BUCKET, MAX_GALLERY_IMAGES, checkFileMeta, type ResourceType } from "@/lib/free-resources";
import type { FieldErrors } from "@/lib/admin/validation";

type CreateProps = {
  mode: "create";
  courseId: string;
  subjectId: string | null;
  backHref: string;
};
type EditProps = {
  mode: "edit";
  resourceId: string;
  resourceType: ResourceType;
  initial: { title: string; description: string; url: string };
  backHref: string;
};

const TYPE_OPTIONS: { value: ResourceType; label: string }[] = [
  { value: "pdf", label: "PDF document" },
  { value: "image", label: "Images (up to 15, slide through)" },
  { value: "url", label: "External link" },
];

export function ResourceForm(props: CreateProps | EditProps) {
  const router = useRouter();
  const isEdit = props.mode === "edit";
  const [type, setType] = useState<ResourceType>(isEdit ? props.resourceType : "pdf");
  const [title, setTitle] = useState(isEdit ? props.initial.title : "");
  const [description, setDescription] = useState(isEdit ? props.initial.description : "");
  const [url, setUrl] = useState(isEdit ? props.initial.url : "");
  const [file, setFile] = useState<File | null>(null);
  const [images, setImages] = useState<File[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    setBusy(true);
    try {
      if (props.mode === "edit") {
        const r = await updateResource(props.resourceId, { title, description, url });
        if (r.ok) {
          toast.success("Resource saved.");
          router.refresh();
        } else {
          setErrors(r.fieldErrors ?? {});
          setFormError(r.error);
        }
        return;
      }

      if (type === "url") {
        const r = await createUrlResource({ courseId: props.courseId, subjectId: props.subjectId, title, description, url });
        if (!r.ok) {
          setErrors(r.fieldErrors ?? {});
          setFormError(r.error);
          return;
        }
        toast.success("Draft resource created.");
        router.push(`/admin/free-resources/${r.data.id}`);
        return;
      }

      // Image gallery: upload every image (1 to 15), then create ONE resource holding them all.
      if (type === "image") {
        if (images.length < 1) {
          setErrors({ file: "Choose at least one image." });
          return;
        }
        if (images.length > MAX_GALLERY_IMAGES) {
          setErrors({ file: `You can add at most ${MAX_GALLERY_IMAGES} images to one resource.` });
          return;
        }
        const uploaded = await uploadImageFiles(props.courseId, props.subjectId, images, (d, t) =>
          setProgress(`Uploading image ${Math.min(d + 1, t)} of ${t}…`),
        );
        if (!uploaded.ok) {
          setFormError(uploaded.error);
          return;
        }
        setProgress("Checking files…");
        const created = await createImageResource({
          courseId: props.courseId,
          subjectId: props.subjectId,
          title,
          description,
          paths: uploaded.paths,
        });
        if (!created.ok) {
          setErrors(created.fieldErrors ?? {});
          setFormError(created.error);
          return;
        }
        toast.success("Draft image resource created.");
        router.push(`/admin/free-resources/${created.data.id}`);
        return;
      }

      // PDF upload: ask the server for permission, upload straight to private storage,
      // then let the server verify the file and save the record.
      if (!file) {
        setErrors({ file: "Choose a file to upload." });
        return;
      }
      const wanted = type === "pdf" ? FILE_RULES.pdf.mimes : FILE_RULES.image.mimes;
      const problem = (wanted as readonly string[]).includes(file.type)
        ? checkFileMeta(file.type, file.size)
        : `That is not a ${type === "pdf" ? "PDF" : "PNG, JPEG or WebP"} file.`;
      if (problem) {
        setErrors({ file: problem });
        return;
      }

      const target = await requestUploadTarget({
        courseId: props.courseId,
        subjectId: props.subjectId,
        mimeType: file.type,
        sizeBytes: file.size,
      });
      if (!target.ok) {
        setFormError(target.error);
        return;
      }
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from(FREE_BUCKET)
        .uploadToSignedUrl(target.data.path, target.data.token, file, { contentType: file.type });
      if (uploadError) {
        setFormError("The upload failed. Please check your connection and try again.");
        return;
      }
      const saved = await createFileResource({
        courseId: props.courseId,
        subjectId: props.subjectId,
        path: target.data.path,
        title,
        description,
      });
      if (!saved.ok) {
        setErrors(saved.fieldErrors ?? {});
        setFormError(saved.error);
        return;
      }
      toast.success("Draft resource created.");
      router.push(`/admin/free-resources/${saved.data.id}`);
    } catch {
      setFormError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  const err = (k: string) =>
    errors[k] ? <p className="field-hint" role="alert" style={{ color: "var(--danger-text)" }}>{errors[k]}</p> : null;

  return (
    <form onSubmit={submit} className="admin-form-grid" noValidate>
      {formError && <div className="error-box" role="alert">{formError}</div>}

      {!isEdit && (
        <div>
          <label className="field-label" htmlFor="rtype">Type</label>
          <select id="rtype" className="field-input" value={type} disabled={busy} onChange={(e) => { setType(e.target.value as ResourceType); setFile(null); setImages([]); setErrors({}); }}>
            {TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      )}

      <div>
        <label className="field-label" htmlFor="rtitle">Title</label>
        <input id="rtitle" className="field-input" value={title} maxLength={150} disabled={busy} onChange={(e) => setTitle(e.target.value)} aria-invalid={errors.title ? true : undefined} />
        {err("title")}
      </div>

      <div>
        <label className="field-label" htmlFor="rdesc">Description (optional)</label>
        <textarea id="rdesc" className="field-input" rows={4} value={description} maxLength={2000} disabled={busy} onChange={(e) => setDescription(e.target.value)} />
        {err("description")}
      </div>

      {type === "url" && (
        <div>
          <label className="field-label" htmlFor="rurl">Link address</label>
          <input id="rurl" type="url" inputMode="url" className="field-input" placeholder="https://" value={url} disabled={busy} onChange={(e) => setUrl(e.target.value)} aria-invalid={errors.url ? true : undefined} />
          <p className="field-hint">Only secure https:// links. It opens in a new tab.</p>
          {err("url")}
        </div>
      )}

      {!isEdit && type !== "url" && (
        <div>
          <label className="field-label" htmlFor="rfile">{type === "image" ? "Images" : "File"}</label>
          <input
            id="rfile"
            type="file"
            className="field-input"
            disabled={busy}
            multiple={type === "image"}
            accept={type === "pdf" ? "application/pdf" : "image/png,image/jpeg,image/webp"}
            onChange={(e) => {
              if (type === "image") setImages(Array.from(e.target.files ?? []));
              else setFile(e.target.files?.[0] ?? null);
            }}
          />
          {type === "image" && images.length > 0 && (
            <p className="field-hint">{images.length} image{images.length === 1 ? "" : "s"} selected, shown in this order. You can reorder them after saving.</p>
          )}
          <p className="field-hint">{FILE_RULES[type].label}. The file is stored privately and shown in the in-app viewer.</p>
          {err("file")}
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem" }}>
        <button type="submit" className="primary-button" disabled={busy}>
          {busy ? (progress ?? (isEdit ? "Saving…" : "Uploading…")) : isEdit ? "Save changes" : "Create draft resource"}
        </button>
        <Link href={props.backHref} className="secondary-button">{isEdit ? "Back" : "Cancel"}</Link>
      </div>
    </form>
  );
}