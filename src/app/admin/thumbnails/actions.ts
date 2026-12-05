"use server";

import { revalidatePath } from "next/cache";
import { authorizeAction, type StaffContext } from "@/lib/admin/access";
import { writeAuditLog } from "@/lib/admin/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/learning";
import { sniffMime } from "@/lib/free-resources";
import {
  THUMB_BUCKET,
  THUMB_KINDS,
  THUMB_TABLE,
  buildThumbPath,
  checkThumbMeta,
  isValidThumbPath,
  type ThumbKind,
} from "@/lib/thumbnails";

// Same rules as editing the item itself: role check on the server, the caller's own session
// for the database write (RLS is the second lock), editors on drafts only, audit log.
// The service role is used only for storage.

type Fail = { ok: false; error: string };
type Loaded = { ok: true; kind: ThumbKind; id: string; current: string | null } | Fail;

async function loadItem(staff: StaffContext, kindRaw: unknown, idRaw: unknown): Promise<Loaded> {
  if (typeof kindRaw !== "string" || !(THUMB_KINDS as readonly string[]).includes(kindRaw)) {
    return { ok: false, error: "Invalid item." };
  }
  const kind = kindRaw as ThumbKind;
  if (typeof idRaw !== "string" || !UUID_RE.test(idRaw)) return { ok: false, error: "Invalid item." };
  const id = idRaw.toLowerCase();

  const { data, error } = await staff.supabase
    .from(THUMB_TABLE[kind])
    .select("id, status, thumbnail_path")
    .eq("id", id)
    .maybeSingle();
  if (error) return { ok: false, error: "The item could not be loaded." };
  if (!data) return { ok: false, error: "Item not found." };
  if (data.status !== "draft" && !staff.can("content.publish")) {
    return { ok: false, error: "Only an administrator can change this once it is published or archived." };
  }
  return { ok: true, kind, id, current: (data.thumbnail_path as string | null) ?? null };
}

async function removeObject(path: string | null, kind: ThumbKind, id: string) {
  if (!path || !isValidThumbPath(path, kind, id)) return;
  const admin = createAdminClient();
  if (!admin) return;
  const { error } = await admin.storage.from(THUMB_BUCKET).remove([path]);
  if (error) console.error("Thumbnail cleanup failed:", error.message);
}

function refresh() {
  revalidatePath("/learn", "layout");
}

// Step 1: ask permission to upload ONE thumbnail. Returns a safe random path and a single-use token.
export async function requestThumbnailUpload(input: {
  kind: string;
  entityId: string;
  mimeType: string;
  sizeBytes: number;
}): Promise<{ ok: true; path: string; token: string } | Fail> {
  const auth = await authorizeAction("content.edit");
  if (!auth.ok) return auth;

  const item = await loadItem(auth.staff, input.kind, input.entityId);
  if (!item.ok) return item;

  const mime = typeof input.mimeType === "string" ? input.mimeType : "";
  const problem = checkThumbMeta(mime, Number(input.sizeBytes));
  if (problem) return { ok: false, error: problem };

  const path = buildThumbPath(item.kind, item.id, mime);
  const admin = createAdminClient();
  if (!path || !admin) return { ok: false, error: "Uploads are not available right now." };

  const { data, error } = await admin.storage.from(THUMB_BUCKET).createSignedUploadUrl(path);
  if (error || !data?.token) return { ok: false, error: "Could not start the upload. Please try again." };
  return { ok: true, path, token: data.token };
}

// Step 2: after the browser uploaded, verify the file for real, then save the path on the item.
export async function saveThumbnail(input: {
  kind: string;
  entityId: string;
  path: string;
}): Promise<{ ok: true } | Fail> {
  const auth = await authorizeAction("content.edit");
  if (!auth.ok) return auth;
  const { staff } = auth;

  const item = await loadItem(staff, input.kind, input.entityId);
  if (!item.ok) return item;

  const path = typeof input.path === "string" ? input.path : "";
  if (!isValidThumbPath(path, item.kind, item.id)) return { ok: false, error: "Invalid file reference." };

  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "Uploads are not available right now." };
  const discard = () => admin.storage.from(THUMB_BUCKET).remove([path]);

  // Does the object exist, and what do its stored size and type say?
  const slash = path.lastIndexOf("/");
  const name = path.slice(slash + 1);
  const { data: listed } = await admin.storage
    .from(THUMB_BUCKET)
    .list(path.slice(0, slash), { limit: 5, search: name });
  const object = listed?.find((o) => o.name === name);
  if (!object) return { ok: false, error: "The uploaded file was not found. Please upload it again." };

  const size = Number((object.metadata as { size?: number } | null)?.size ?? 0);
  const storedMime = String((object.metadata as { mimetype?: string } | null)?.mimetype ?? "");
  const problem = checkThumbMeta(storedMime, size);
  if (problem) {
    await discard();
    return { ok: false, error: problem };
  }

  // Look at the first bytes: it must really be the image type it claims to be.
  const signed = await admin.storage.from(THUMB_BUCKET).createSignedUrl(path, 30);
  let sniffed: string | null = null;
  if (signed.data?.signedUrl) {
    try {
      const res = await fetch(signed.data.signedUrl, { headers: { Range: "bytes=0-31" } });
      sniffed = sniffMime(new Uint8Array(await res.arrayBuffer()));
    } catch {
      sniffed = null;
    }
  }
  if (!sniffed || sniffed !== storedMime) {
    await discard();
    return { ok: false, error: "The file is not a valid PNG, JPEG or WebP image. Nothing was saved." };
  }

  const { data: updated, error } = await staff.supabase
    .from(THUMB_TABLE[item.kind])
    .update({ thumbnail_path: path })
    .eq("id", item.id)
    .select("id")
    .maybeSingle();
  if (error || !updated) {
    await discard();
    return { ok: false, error: "You do not have permission to change this thumbnail." };
  }

  await removeObject(item.current, item.kind, item.id); // the replaced image is no longer needed
  await writeAuditLog({
    actorUserId: staff.userId,
    action: "thumbnail.set",
    entityType: item.kind,
    entityId: item.id,
    details: { size_bytes: size, replaced: !!item.current },
  });
  refresh();
  return { ok: true };
}

export async function removeThumbnail(input: { kind: string; entityId: string }): Promise<{ ok: true } | Fail> {
  const auth = await authorizeAction("content.edit");
  if (!auth.ok) return auth;
  const { staff } = auth;

  const item = await loadItem(staff, input.kind, input.entityId);
  if (!item.ok) return item;
  if (!item.current) return { ok: true };

  const { data: updated, error } = await staff.supabase
    .from(THUMB_TABLE[item.kind])
    .update({ thumbnail_path: null })
    .eq("id", item.id)
    .select("id")
    .maybeSingle();
  if (error || !updated) return { ok: false, error: "You do not have permission to change this thumbnail." };

  await removeObject(item.current, item.kind, item.id);
  await writeAuditLog({
    actorUserId: staff.userId,
    action: "thumbnail.remove",
    entityType: item.kind,
    entityId: item.id,
    details: {},
  });
  refresh();
  return { ok: true };
}