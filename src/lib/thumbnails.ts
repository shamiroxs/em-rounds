import { MIME_EXT } from "@/lib/free-resources";

export const THUMB_BUCKET = "thumbnails";
export const THUMB_MAX_BYTES = 2 * 1024 * 1024;
export const THUMB_MIMES = ["image/png", "image/jpeg", "image/webp"] as const;

export type ThumbKind = "course" | "resource" | "lecture";
export const THUMB_KINDS: readonly ThumbKind[] = ["course", "resource", "lecture"];
export const THUMB_TABLE = { course: "courses", resource: "free_resources", lecture: "lectures" } as const;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ANY_PATH_RE = new RegExp(`^(course|resource|lecture)/${UUID}/${UUID}\\.(png|jpg|webp)$`);

export function checkThumbMeta(mime: string, size: number): string | null {
  if (!(THUMB_MIMES as readonly string[]).includes(mime)) return "Use a PNG, JPEG or WebP image.";
  if (!Number.isFinite(size) || size <= 0) return "The file is empty.";
  if (size > THUMB_MAX_BYTES) return "The thumbnail must be 2 MB or smaller.";
  return null;
}

/** Paths are always generated here, never taken from a file name. */
export function buildThumbPath(kind: ThumbKind, entityId: string, mime: string): string | null {
  if (!(THUMB_MIMES as readonly string[]).includes(mime)) return null;
  const ext = MIME_EXT[mime];
  if (!ext) return null;
  return `${kind}/${entityId.toLowerCase()}/${crypto.randomUUID()}.${ext}`;
}

export function isValidThumbPath(path: string, kind: ThumbKind, entityId: string): boolean {
  const m = new RegExp(`^${kind}/(${UUID})/(${UUID})\\.(png|jpg|webp)$`).exec(path);
  return !!m && m[1] === entityId.toLowerCase();
}

/** Public address of a thumbnail, or null when there is none / the value looks wrong. */
export function thumbnailUrl(path: string | null | undefined): string | null {
  if (!path || !ANY_PATH_RE.test(path)) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return null;
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/${THUMB_BUCKET}/${path}`;
}