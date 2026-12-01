"use server";

import { revalidatePath } from "next/cache";
import { authorizeAction } from "@/lib/admin/access";
import { writeAuditLog } from "@/lib/admin/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/learning";
import {
  SORT_MAX,
  canTransition,
  isContentStatus,
  statusActionName,
  type ContentStatus,
  type FieldErrors,
} from "@/lib/admin/validation";
import {
  FREE_BUCKET,
  buildStoragePath,
  checkFileMeta,
  fileTypeForMime,
  isValidStoragePath,
  sniffMime,
  validateExternalUrl,
  validateResourceText,
} from "@/lib/free-resources";

// Every action: 1) role check on the server, 2) full re-validation of input,
// 3) database writes with the caller's OWN session (RLS is the second lock),
// 4) audit log entry. The service role is used ONLY for storage operations.

export type ResourceResult<T = undefined> =
  | (T extends undefined ? { ok: true } : { ok: true; data: T })
  | { ok: false; error: string; fieldErrors?: FieldErrors };

function dbError(error: { code?: string; message?: string }): string {
  if (error.code === "42501") return "The database refused this change for your role.";
  if (error.code === "23503") return "That subject does not belong to this course.";
  if (error.code === "P0001") return error.message ?? "That change is not allowed.";
  console.error("Free resource database error:", error.code, error.message);
  return "Something went wrong while saving. Please try again.";
}

type Target = { courseId: string; subjectId: string | null; courseSlug: string };

// Confirms the course is a free-access, non-archived course and that the
// subject (if any) belongs to it.
async function resolveTarget(
  staff: { supabase: import("@supabase/supabase-js").SupabaseClient },
  courseId: unknown,
  subjectId: unknown,
): Promise<{ ok: true; target: Target } | { ok: false; error: string }> {
  if (typeof courseId !== "string" || !UUID_RE.test(courseId)) return { ok: false, error: "Invalid course." };
  const subject = typeof subjectId === "string" && subjectId ? subjectId : null;
  if (subject && !UUID_RE.test(subject)) return { ok: false, error: "Invalid subject." };

  const { data: course, error } = await staff.supabase
    .from("courses")
    .select("id, slug, status, access_mode")
    .eq("id", courseId)
    .maybeSingle();
  if (error) return { ok: false, error: dbError(error) };
  if (!course) return { ok: false, error: "Course not found." };
  if (course.access_mode !== "free") {
    return { ok: false, error: "Free resources can only be added to a free-access course." };
  }
  if (course.status === "archived") return { ok: false, error: "This course is archived. Restore it first." };

  if (subject) {
    const { data: s, error: sErr } = await staff.supabase
      .from("subjects")
      .select("id, course_id, status")
      .eq("id", subject)
      .maybeSingle();
    if (sErr) return { ok: false, error: dbError(sErr) };
    if (!s || s.course_id !== courseId) return { ok: false, error: "That subject does not belong to this course." };
    if (s.status === "archived") return { ok: false, error: "That subject is archived." };
  }
  return { ok: true, target: { courseId, subjectId: subject, courseSlug: course.slug as string } };
}

function refresh(target: { courseId: string; subjectId: string | null; courseSlug?: string }) {
  revalidatePath(`/admin/courses/${target.courseId}`);
  if (target.subjectId) revalidatePath(`/admin/subjects/${target.subjectId}`);
  revalidatePath("/learn");
  if (target.courseSlug) {
    revalidatePath(`/learn/${target.courseSlug}`);
  }
}

async function nextSortOrder(
  staff: { supabase: import("@supabase/supabase-js").SupabaseClient },
  target: Target,
): Promise<number> {
  let q = staff.supabase
    .from("free_resources")
    .select("sort_order")
    .eq("course_id", target.courseId)
    .order("sort_order", { ascending: false })
    .limit(1);
  q = target.subjectId ? q.eq("subject_id", target.subjectId) : q.is("subject_id", null);
  const { data } = await q;
  const top = (data?.[0]?.sort_order as number | undefined) ?? 0;
  return Math.min(top + 10, SORT_MAX);
}

// ---------------------------------------------------------------------------
// Upload step 1: the browser asks for permission to upload ONE file.
// The server checks role, course, type and size, picks a safe random path, and
// returns a single-use upload token. The browser never sees any secret key.
// ---------------------------------------------------------------------------
export async function requestUploadTarget(input: {
  courseId: string;
  subjectId: string | null;
  mimeType: string;
  sizeBytes: number;
}): Promise<ResourceResult<{ path: string; token: string }>> {
  const auth = await authorizeAction("content.edit");
  if (!auth.ok) return auth;
  const { staff } = auth;

  const resolved = await resolveTarget(staff, input.courseId, input.subjectId);
  if (!resolved.ok) return resolved;

  const mime = typeof input.mimeType === "string" ? input.mimeType : "";
  const meta = checkFileMeta(mime, Number(input.sizeBytes));
  if (meta) return { ok: false, error: meta };

  const path = buildStoragePath(resolved.target.courseId, mime);
  const admin = createAdminClient();
  if (!path || !admin) return { ok: false, error: "File uploads are not available right now." };

  const { data, error } = await admin.storage.from(FREE_BUCKET).createSignedUploadUrl(path);
  if (error || !data?.token) {
    console.error("Signed upload URL failed:", error?.message);
    return { ok: false, error: "Could not start the upload. Please try again." };
  }
  return { ok: true, data: { path, token: data.token } };
}

// ---------------------------------------------------------------------------
// Upload step 2: after the browser has uploaded, the server verifies the object
// (size, declared type and real file signature) and only then saves the record.
// ---------------------------------------------------------------------------
export async function createFileResource(input: {
  courseId: string;
  subjectId: string | null;
  path: string;
  title: string;
  description: string;
}): Promise<ResourceResult<{ id: string }>> {
  const auth = await authorizeAction("content.edit");
  if (!auth.ok) return auth;
  const { staff } = auth;

  const resolved = await resolveTarget(staff, input.courseId, input.subjectId);
  if (!resolved.ok) return resolved;
  const { target } = resolved;

  const text = validateResourceText({ title: input.title, description: input.description });
  if (!text.ok) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors: text.fieldErrors };

  const path = typeof input.path === "string" ? input.path : "";
  if (!isValidStoragePath(path, target.courseId)) return { ok: false, error: "Invalid file reference." };

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "File uploads are not available right now." };

  const discard = async () => {
    await admin.storage.from(FREE_BUCKET).remove([path]);
  };

  // 1. Does the object exist, and what do its stored size and type say?
  const slash = path.lastIndexOf("/");
  const { data: listed } = await admin.storage
    .from(FREE_BUCKET)
    .list(path.slice(0, slash), { limit: 5, search: path.slice(slash + 1) });
  const object = listed?.find((o) => o.name === path.slice(slash + 1));
  const size = Number((object?.metadata as { size?: number } | null)?.size ?? 0);
  const storedMime = String((object?.metadata as { mimetype?: string } | null)?.mimetype ?? "");
  if (!object) return { ok: false, error: "The uploaded file was not found. Please upload it again." };

  const meta = checkFileMeta(storedMime, size);
  if (meta) {
    await discard();
    return { ok: false, error: meta };
  }

  // 2. Read only the first bytes and confirm the file really is what it claims.
  const signed = await admin.storage.from(FREE_BUCKET).createSignedUrl(path, 30);
  if (!signed.data?.signedUrl) {
    await discard();
    return { ok: false, error: "Could not verify the file. Please upload it again." };
  }
  let sniffed: string | null = null;
  try {
    const res = await fetch(signed.data.signedUrl, { headers: { Range: "bytes=0-31" } });
    sniffed = sniffMime(new Uint8Array(await res.arrayBuffer()));
  } catch {
    sniffed = null;
  }
  if (!sniffed || sniffed !== storedMime) {
    await discard();
    return { ok: false, error: "The file contents do not match a supported PDF or image. Nothing was saved." };
  }

  const type = fileTypeForMime(storedMime);
  if (type !== "pdf") {
    await discard();
    return { ok: false, error: "Only a PDF can be saved this way. Images are added as an image gallery." };
  }

  // 3. Save the record as a DRAFT with the caller's own session.
  const sortOrder = await nextSortOrder(staff, target);
  const { data, error } = await staff.supabase
    .from("free_resources")
    .insert({
      course_id: target.courseId,
      subject_id: target.subjectId,
      title: text.value.title,
      description: text.value.description,
      resource_type: type,
      storage_path: path,
      mime_type: storedMime,
      file_size_bytes: size,
      status: "draft",
      sort_order: sortOrder,
      created_by: staff.userId,
    })
    .select("id")
    .single();
  if (error || !data) {
    await discard();
    return { ok: false, error: dbError(error ?? {}) };
  }

  await writeAuditLog({
    actorUserId: staff.userId,
    action: "free_resource.create",
    entityType: "free_resource",
    entityId: data.id,
    details: { title: text.value.title, type, course_id: target.courseId, subject_id: target.subjectId, size_bytes: size },
  });
  refresh(target);
  return { ok: true, data: { id: data.id } };
}

export async function createUrlResource(input: {
  courseId: string;
  subjectId: string | null;
  title: string;
  description: string;
  url: string;
}): Promise<ResourceResult<{ id: string }>> {
  const auth = await authorizeAction("content.edit");
  if (!auth.ok) return auth;
  const { staff } = auth;

  const resolved = await resolveTarget(staff, input.courseId, input.subjectId);
  if (!resolved.ok) return resolved;
  const { target } = resolved;

  const text = validateResourceText({ title: input.title, description: input.description });
  const link = validateExternalUrl(input.url);
  const fieldErrors: FieldErrors = { ...(text.ok ? {} : text.fieldErrors), ...(link.ok ? {} : { url: link.error }) };
  if (!text.ok || !link.ok) return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };

  const sortOrder = await nextSortOrder(staff, target);
  const { data, error } = await staff.supabase
    .from("free_resources")
    .insert({
      course_id: target.courseId,
      subject_id: target.subjectId,
      title: text.value.title,
      description: text.value.description,
      resource_type: "url",
      external_url: link.url,
      status: "draft",
      sort_order: sortOrder,
      created_by: staff.userId,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: dbError(error ?? {}) };

  await writeAuditLog({
    actorUserId: staff.userId,
    action: "free_resource.create",
    entityType: "free_resource",
    entityId: data.id,
    details: { title: text.value.title, type: "url", host: new URL(link.url).hostname, course_id: target.courseId },
  });
  refresh(target);
  return { ok: true, data: { id: data.id } };
}

export async function updateResource(
  resourceId: string,
  input: { title: string; description: string; url?: string },
): Promise<ResourceResult> {
  const auth = await authorizeAction("content.edit");
  if (!auth.ok) return auth;
  const { staff } = auth;
  if (!UUID_RE.test(resourceId)) return { ok: false, error: "Invalid resource." };

  const { data: existing, error: readError } = await staff.supabase
    .from("free_resources")
    .select("id, course_id, subject_id, status, resource_type, title, external_url")
    .eq("id", resourceId)
    .maybeSingle();
  if (readError) return { ok: false, error: dbError(readError) };
  if (!existing) return { ok: false, error: "Resource not found." };
  if (existing.status !== "draft" && !staff.can("content.publish")) {
    return { ok: false, error: "Only an administrator can edit a resource that is published or archived." };
  }

  const text = validateResourceText({ title: input.title, description: input.description });
  const patch: Record<string, unknown> = {};
  const fieldErrors: FieldErrors = text.ok ? {} : { ...text.fieldErrors };
  if (existing.resource_type === "url") {
    const link = validateExternalUrl(input.url);
    if (link.ok) patch.external_url = link.url;
    else fieldErrors.url = link.error;
  }
  if (!text.ok || Object.keys(fieldErrors).length > 0) {
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
  }
  patch.title = text.value.title;
  patch.description = text.value.description;

  const { data: updated, error } = await staff.supabase
    .from("free_resources")
    .update(patch)
    .eq("id", resourceId)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: dbError(error) };
  if (!updated) return { ok: false, error: "You do not have permission to change this resource." };

  await writeAuditLog({
    actorUserId: staff.userId,
    action: "free_resource.update",
    entityType: "free_resource",
    entityId: resourceId,
    details: {
      title: text.value.title,
      changed_title: existing.title !== text.value.title,
      changed_url: existing.resource_type === "url" && existing.external_url !== patch.external_url,
    },
  });
  refresh({ courseId: existing.course_id, subjectId: existing.subject_id });
  revalidatePath(`/admin/free-resources/${resourceId}`);
  return { ok: true };
}

export async function setResourceStatus(resourceId: string, nextStatus: string): Promise<ResourceResult> {
  const auth = await authorizeAction("content.publish"); // administrators only
  if (!auth.ok) return auth;
  const { staff } = auth;
  if (!UUID_RE.test(resourceId)) return { ok: false, error: "Invalid resource." };
  if (!isContentStatus(nextStatus)) return { ok: false, error: "Invalid status." };
  const next: ContentStatus = nextStatus;

  const { data: row, error: readError } = await staff.supabase
    .from("free_resources")
    .select("id, status, title, course_id, subject_id, courses(slug, access_mode)")
    .eq("id", resourceId)
    .maybeSingle();
  if (readError) return { ok: false, error: dbError(readError) };
  if (!row) return { ok: false, error: "Resource not found." };

  const course = row.courses as unknown as { slug: string; access_mode: string } | null;
  const current = row.status as ContentStatus;
  if (!canTransition(current, next)) return { ok: false, error: `A ${current} resource cannot be changed to ${next}.` };
  if (next === "published" && course?.access_mode !== "free") {
    return { ok: false, error: "Only resources in a free-access course can be published." };
  }

  const { data: updated, error } = await staff.supabase
    .from("free_resources")
    .update({ status: next })
    .eq("id", resourceId)
    .eq("status", current)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: dbError(error) };
  if (!updated) return { ok: false, error: "The resource changed while you were working. Refresh and try again." };

  await writeAuditLog({
    actorUserId: staff.userId,
    action: `free_resource.${statusActionName(current, next)}`,
    entityType: "free_resource",
    entityId: resourceId,
    details: { title: row.title, from: current, to: next },
  });
  refresh({ courseId: row.course_id, subjectId: row.subject_id, courseSlug: course?.slug });
  revalidatePath(`/admin/free-resources/${resourceId}`);
  return { ok: true };
}

// Only DRAFT resources can be removed. Published ones must be unpublished first.
export async function deleteResource(resourceId: string): Promise<ResourceResult> {
  const auth = await authorizeAction("content.edit");
  if (!auth.ok) return auth;
  const { staff } = auth;
  if (!UUID_RE.test(resourceId)) return { ok: false, error: "Invalid resource." };

  const { data: row, error: readError } = await staff.supabase
    .from("free_resources")
    .select("id, status, title, course_id, subject_id")
    .eq("id", resourceId)
    .maybeSingle();
  if (readError) return { ok: false, error: dbError(readError) };
  if (!row) return { ok: false, error: "Resource not found." };
  if (row.status !== "draft") {
    return { ok: false, error: "Only a draft resource can be deleted. Unpublish or archive it instead." };
  }

  // Remember the file location (staff sessions cannot read it) before deleting the row.
  const admin = createAdminClient();
  const { data: file } = admin
    ? await admin.from("free_resources").select("storage_path").eq("id", resourceId).maybeSingle()
    : { data: null };
  const { data: images } = admin
    ? await admin.from("free_resource_images").select("storage_path").eq("resource_id", resourceId)
    : { data: null };

  const { data: deleted, error } = await staff.supabase
    .from("free_resources")
    .delete()
    .eq("id", resourceId)
    .eq("status", "draft")
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: dbError(error) };
  if (!deleted) return { ok: false, error: "The resource could not be deleted. Refresh and try again." };

    if (admin) {
    const paths = Array.from(
      new Set(
        [file?.storage_path, ...(images ?? []).map((i) => i.storage_path)].filter(
          (p): p is string => typeof p === "string" && p.length > 0,
        ),
      ),
    );
    if (paths.length > 0) {
      const { error: removeError } = await admin.storage.from(FREE_BUCKET).remove(paths);
      if (removeError) console.error("Storage cleanup failed:", removeError.message);
    }
  }

  await writeAuditLog({
    actorUserId: staff.userId,
    action: "free_resource.delete",
    entityType: "free_resource",
    entityId: resourceId,
    details: { title: row.title, course_id: row.course_id },
  });
  refresh({ courseId: row.course_id, subjectId: row.subject_id });
  return { ok: true };
}

export async function moveResource(resourceId: string, direction: string): Promise<ResourceResult> {
  const auth = await authorizeAction("content.publish"); // reordering is administrator-only, like subjects
  if (!auth.ok) return auth;
  const { staff } = auth;
  if (!UUID_RE.test(resourceId)) return { ok: false, error: "Invalid resource." };
  if (direction !== "up" && direction !== "down") return { ok: false, error: "Invalid direction." };

  const { data: item, error: itemError } = await staff.supabase
    .from("free_resources")
    .select("id, course_id, subject_id, title")
    .eq("id", resourceId)
    .maybeSingle();
  if (itemError) return { ok: false, error: dbError(itemError) };
  if (!item) return { ok: false, error: "Resource not found." };

  let q = staff.supabase
    .from("free_resources")
    .select("id, sort_order")
    .eq("course_id", item.course_id)
    .order("sort_order")
    .order("title")
    .order("id");
  q = item.subject_id ? q.eq("subject_id", item.subject_id) : q.is("subject_id", null);
  const { data: siblings, error: sibError } = await q;
  if (sibError) return { ok: false, error: dbError(sibError) };
  const list = (siblings ?? []) as { id: string; sort_order: number }[];

  const index = list.findIndex((s) => s.id === resourceId);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= list.length) return { ok: true };

  const reordered = [...list];
  [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
  const step = reordered.length * 10 <= SORT_MAX ? 10 : 1;
  for (let i = 0; i < reordered.length; i++) {
    const order = (i + 1) * step;
    if (reordered[i].sort_order === order) continue;
    const { error } = await staff.supabase.from("free_resources").update({ sort_order: order }).eq("id", reordered[i].id);
    if (error) return { ok: false, error: dbError(error) };
  }

  await writeAuditLog({
    actorUserId: staff.userId,
    action: "free_resource.reorder",
    entityType: "free_resource",
    entityId: resourceId,
    details: { direction, title: item.title },
  });
  refresh({ courseId: item.course_id, subjectId: item.subject_id });
  return { ok: true };
}