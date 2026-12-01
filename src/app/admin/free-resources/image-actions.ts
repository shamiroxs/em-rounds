"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { authorizeAction } from "@/lib/admin/access";
import { writeAuditLog } from "@/lib/admin/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/learning";
import { SORT_MAX, type FieldErrors } from "@/lib/admin/validation";
import {
  FREE_BUCKET,
  MAX_GALLERY_IMAGES,
  checkFileMeta,
  fileTypeForMime,
  isValidStoragePath,
  sniffMime,
  validateResourceText,
} from "@/lib/free-resources";

// Image galleries: one resource title, up to 15 images.
// Same rules as the other actions: role check -> re-validation -> database writes
// with the caller's own session (RLS) -> audit log. Service role = storage only.

type Result<T = undefined> =
  | (T extends undefined ? { ok: true } : { ok: true; data: T })
  | { ok: false; error: string; fieldErrors?: FieldErrors };

function dbError(error: { code?: string; message?: string }): string {
  if (error.code === "42501") return "The database refused this change for your role.";
  if (error.code === "P0001") return error.message ?? "That change is not allowed.";
  console.error("Gallery database error:", error.code, error.message);
  return "Something went wrong while saving. Please try again.";
}

async function removeObjects(paths: string[]) {
  const admin = createAdminClient();
  if (!admin || paths.length === 0) return;
  const { error } = await admin.storage.from(FREE_BUCKET).remove(paths);
  if (error) console.error("Storage cleanup failed:", error.message);
}

// Confirms every path was generated for this course, exists in storage, is within the
// size limit, and really is an image (first bytes checked). Any failure discards ALL paths.
async function verifyImages(
  admin: SupabaseClient,
  courseId: string,
  paths: string[],
): Promise<{ ok: true; files: { path: string; mime: string; size: number }[] } | { ok: false; error: string }> {
  const files: { path: string; mime: string; size: number }[] = [];
  for (const path of paths) {
    if (!isValidStoragePath(path, courseId)) return { ok: false, error: "Invalid file reference." };
    const slash = path.lastIndexOf("/");
    const name = path.slice(slash + 1);
    const { data: listed } = await admin.storage.from(FREE_BUCKET).list(path.slice(0, slash), { limit: 5, search: name });
    const object = listed?.find((o) => o.name === name);
    if (!object) return { ok: false, error: "An uploaded image was not found. Please upload again." };
    const size = Number((object.metadata as { size?: number } | null)?.size ?? 0);
    const mime = String((object.metadata as { mimetype?: string } | null)?.mimetype ?? "");
    const problem = checkFileMeta(mime, size);
    if (problem) return { ok: false, error: problem };
    if (fileTypeForMime(mime) !== "image") return { ok: false, error: "Only PNG, JPEG and WebP images are allowed." };

    const signed = await admin.storage.from(FREE_BUCKET).createSignedUrl(path, 30);
    if (!signed.data?.signedUrl) return { ok: false, error: "Could not verify an image. Please upload again." };
    let sniffed: string | null = null;
    try {
      const res = await fetch(signed.data.signedUrl, { headers: { Range: "bytes=0-31" } });
      sniffed = sniffMime(new Uint8Array(await res.arrayBuffer()));
    } catch {
      sniffed = null;
    }
    if (!sniffed || sniffed !== mime) {
      return { ok: false, error: "One of the files is not a real PNG, JPEG or WebP image. Nothing was saved." };
    }
    files.push({ path, mime, size });
  }
  return { ok: true, files };
}

function cleanPaths(input: unknown): string[] | null {
  if (!Array.isArray(input)) return null;
  if (input.some((p) => typeof p !== "string")) return null;
  const unique = Array.from(new Set(input as string[]));
  return unique.length === input.length ? unique : null;
}

function refresh(courseId: string, subjectId: string | null, resourceId?: string) {
  revalidatePath(`/admin/courses/${courseId}`);
  if (subjectId) revalidatePath(`/admin/subjects/${subjectId}`);
  if (resourceId) {
    revalidatePath(`/admin/free-resources/${resourceId}`);
    revalidatePath(`/learn/resources/${resourceId}`);
  }
  revalidatePath("/learn");
}

// The browser calls this when an upload batch fails half-way, to remove stray files.
export async function discardUploads(courseId: string, paths: string[]): Promise<Result> {
  const auth = await authorizeAction("content.edit");
  if (!auth.ok) return auth;
  const list = cleanPaths(paths);
  if (!UUID_RE.test(courseId) || !list || list.length > MAX_GALLERY_IMAGES) return { ok: false, error: "Invalid request." };
  await removeObjects(list.filter((p) => isValidStoragePath(p, courseId)));
  return { ok: true };
}

// Creates a NEW image resource (draft) from already-uploaded files (1 to 15).
export async function createImageResource(input: {
  courseId: string;
  subjectId: string | null;
  title: string;
  description: string;
  paths: string[];
}): Promise<Result<{ id: string }>> {
  const auth = await authorizeAction("content.edit");
  if (!auth.ok) return auth;
  const { staff } = auth;

  const paths = cleanPaths(input.paths);
  if (!UUID_RE.test(input.courseId) || !paths) return { ok: false, error: "Invalid request." };
  const subjectId = typeof input.subjectId === "string" && input.subjectId ? input.subjectId : null;
  if (subjectId && !UUID_RE.test(subjectId)) return { ok: false, error: "Invalid subject." };

  const fail = async (error: string, fieldErrors?: FieldErrors): Promise<Result<{ id: string }>> => {
    await removeObjects(paths.filter((p) => isValidStoragePath(p, input.courseId)));
    return { ok: false, error, fieldErrors };
  };

  if (paths.length < 1 || paths.length > MAX_GALLERY_IMAGES) {
    return fail(`Choose between 1 and ${MAX_GALLERY_IMAGES} images.`);
  }
  const text = validateResourceText({ title: input.title, description: input.description });
  if (!text.ok) return fail("Please fix the highlighted fields.", text.fieldErrors);

  const { data: course, error: courseError } = await staff.supabase
    .from("courses")
    .select("id, slug, status, access_mode")
    .eq("id", input.courseId)
    .maybeSingle();
  if (courseError) return fail(dbError(courseError));
  if (!course) return fail("Course not found.");
  if (course.access_mode !== "free") return fail("Free resources can only be added to a free-access course.");
  if (course.status === "archived") return fail("This course is archived. Restore it first.");
  if (subjectId) {
    const { data: s } = await staff.supabase.from("subjects").select("id, course_id, status").eq("id", subjectId).maybeSingle();
    if (!s || s.course_id !== input.courseId) return fail("That subject does not belong to this course.");
    if (s.status === "archived") return fail("That subject is archived.");
  }

  const admin = createAdminClient();
  if (!admin) return fail("File uploads are not available right now.");
  const verified = await verifyImages(admin, input.courseId, paths);
  if (!verified.ok) return fail(verified.error);

  // Sort order of the new resource among its siblings.
  let q = staff.supabase.from("free_resources").select("sort_order").eq("course_id", input.courseId).order("sort_order", { ascending: false }).limit(1);
  q = subjectId ? q.eq("subject_id", subjectId) : q.is("subject_id", null);
  const { data: top } = await q;
  const sortOrder = Math.min(((top?.[0]?.sort_order as number | undefined) ?? 0) + 10, SORT_MAX);

  const { data: parent, error } = await staff.supabase
    .from("free_resources")
    .insert({
      course_id: input.courseId,
      subject_id: subjectId,
      title: text.value.title,
      description: text.value.description,
      resource_type: "image",
      status: "draft",
      sort_order: sortOrder,
      created_by: staff.userId,
    })
    .select("id")
    .single();
  if (error || !parent) return fail(dbError(error ?? {}));

  const { error: imagesError } = await staff.supabase.from("free_resource_images").insert(
    verified.files.map((f, i) => ({
      resource_id: parent.id,
      storage_path: f.path,
      mime_type: f.mime,
      file_size_bytes: f.size,
      sort_order: (i + 1) * 10,
    })),
  );
  if (imagesError) {
    await staff.supabase.from("free_resources").delete().eq("id", parent.id);
    return fail(dbError(imagesError));
  }

  await writeAuditLog({
    actorUserId: staff.userId,
    action: "free_resource.create",
    entityType: "free_resource",
    entityId: parent.id,
    details: { title: text.value.title, type: "image", images: paths.length, course_id: input.courseId, subject_id: subjectId },
  });
  refresh(input.courseId, subjectId);
  return { ok: true, data: { id: parent.id } };
}

// Loads an image resource the caller may edit.
async function loadEditable(resourceId: string) {
  const auth = await authorizeAction("content.edit");
  if (!auth.ok) return { ok: false as const, error: auth.error };
  const { staff } = auth;
  if (!UUID_RE.test(resourceId)) return { ok: false as const, error: "Invalid resource." };
  const { data: resource, error } = await staff.supabase
    .from("free_resources")
    .select("id, course_id, subject_id, status, resource_type, title")
    .eq("id", resourceId)
    .maybeSingle();
  if (error) return { ok: false as const, error: dbError(error) };
  if (!resource) return { ok: false as const, error: "Resource not found." };
  if (resource.resource_type !== "image") return { ok: false as const, error: "This is not an image resource." };
  if (resource.status !== "draft" && !staff.can("content.publish")) {
    return { ok: false as const, error: "Only an administrator can change a published or archived resource." };
  }
  return { ok: true as const, staff, resource };
}

// Adds more already-uploaded images to an existing image resource (15 in total at most).
export async function addResourceImages(resourceId: string, rawPaths: string[]): Promise<Result> {
  const loaded = await loadEditable(resourceId);
  const paths = cleanPaths(rawPaths);
  if (!loaded.ok) return { ok: false, error: loaded.error };
  const { staff, resource } = loaded;
  const fail = async (error: string): Promise<Result> => {
    await removeObjects((paths ?? []).filter((p) => isValidStoragePath(p, resource.course_id)));
    return { ok: false, error };
  };
  if (!paths || paths.length === 0) return fail("Choose at least one image.");

  const { count, error: countError } = await staff.supabase
    .from("free_resource_images")
    .select("id", { count: "exact", head: true })
    .eq("resource_id", resourceId);
  if (countError) return fail(dbError(countError));
  const existing = count ?? 0;
  if (existing + paths.length > MAX_GALLERY_IMAGES) {
    return fail(`A gallery can hold ${MAX_GALLERY_IMAGES} images. You can add ${Math.max(0, MAX_GALLERY_IMAGES - existing)} more.`);
  }

  const admin = createAdminClient();
  if (!admin) return fail("File uploads are not available right now.");
  const verified = await verifyImages(admin, resource.course_id, paths);
  if (!verified.ok) return fail(verified.error);

  const { data: last } = await staff.supabase
    .from("free_resource_images")
    .select("sort_order")
    .eq("resource_id", resourceId)
    .order("sort_order", { ascending: false })
    .limit(1);
  let order = (last?.[0]?.sort_order as number | undefined) ?? 0;
  const rows = verified.files.map((f) => {
    order = Math.min(order + 10, SORT_MAX);
    return { resource_id: resourceId, storage_path: f.path, mime_type: f.mime, file_size_bytes: f.size, sort_order: order };
  });
  const { error } = await staff.supabase.from("free_resource_images").insert(rows);
  if (error) return fail(dbError(error));

  await writeAuditLog({
    actorUserId: staff.userId,
    action: "free_resource.images_add",
    entityType: "free_resource",
    entityId: resourceId,
    details: { title: resource.title, added: paths.length },
  });
  refresh(resource.course_id, resource.subject_id, resourceId);
  return { ok: true };
}

// A gallery must keep at least one image.
export async function removeResourceImage(resourceId: string, imageId: string): Promise<Result> {
  const loaded = await loadEditable(resourceId);
  if (!loaded.ok) return { ok: false, error: loaded.error };
  const { staff, resource } = loaded;
  if (!UUID_RE.test(imageId)) return { ok: false, error: "Invalid image." };

  const { count } = await staff.supabase
    .from("free_resource_images")
    .select("id", { count: "exact", head: true })
    .eq("resource_id", resourceId);
  if ((count ?? 0) <= 1) {
    return { ok: false, error: "A gallery needs at least one image. Delete the whole resource instead." };
  }

  const admin = createAdminClient();
  const { data: file } = admin
    ? await admin.from("free_resource_images").select("storage_path").eq("id", imageId).eq("resource_id", resourceId).maybeSingle()
    : { data: null };

  const { data: deleted, error } = await staff.supabase
    .from("free_resource_images")
    .delete()
    .eq("id", imageId)
    .eq("resource_id", resourceId)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: dbError(error) };
  if (!deleted) return { ok: false, error: "The image could not be removed. Refresh and try again." };
  if (file?.storage_path) await removeObjects([file.storage_path]);

  await writeAuditLog({
    actorUserId: staff.userId,
    action: "free_resource.image_remove",
    entityType: "free_resource",
    entityId: resourceId,
    details: { title: resource.title },
  });
  refresh(resource.course_id, resource.subject_id, resourceId);
  return { ok: true };
}

export async function moveResourceImage(resourceId: string, imageId: string, direction: string): Promise<Result> {
  const loaded = await loadEditable(resourceId);
  if (!loaded.ok) return { ok: false, error: loaded.error };
  const { staff, resource } = loaded;
  if (!UUID_RE.test(imageId)) return { ok: false, error: "Invalid image." };
  if (direction !== "up" && direction !== "down") return { ok: false, error: "Invalid direction." };

  const { data, error: listError } = await staff.supabase
    .from("free_resource_images")
    .select("id, sort_order")
    .eq("resource_id", resourceId)
    .order("sort_order")
    .order("id");
  if (listError) return { ok: false, error: dbError(listError) };
  const list = (data ?? []) as { id: string; sort_order: number }[];
  const index = list.findIndex((i) => i.id === imageId);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= list.length) return { ok: true };

  const reordered = [...list];
  [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
  for (let i = 0; i < reordered.length; i++) {
    const order = (i + 1) * 10;
    if (reordered[i].sort_order === order) continue;
    const { error } = await staff.supabase.from("free_resource_images").update({ sort_order: order }).eq("id", reordered[i].id);
    if (error) return { ok: false, error: dbError(error) };
  }
  refresh(resource.course_id, resource.subject_id, resourceId);
  return { ok: true };
}