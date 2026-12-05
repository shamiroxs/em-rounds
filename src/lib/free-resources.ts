// Pure rules for the Free Content Library. No framework or database imports,
// so they run on the server (always) and in the browser (convenience only).
import { cleanText, DESCRIPTION_MAX, TITLE_MAX, TITLE_MIN, type FieldErrors } from "@/lib/admin/validation";

export const FREE_BUCKET = "free-resources";
export const SIGNED_URL_TTL_SECONDS = 60;

export const MAX_GALLERY_IMAGES = 15;

export type ResourceType = "pdf" | "image" | "url";
export const RESOURCE_TYPES: readonly ResourceType[] = ["pdf", "image", "url"];

export const FILE_RULES = {
  pdf: { mimes: ["application/pdf"], maxBytes: 30 * 1024 * 1024, label: "PDF (up to 30 MB)" },
  image: {
    mimes: ["image/png", "image/jpeg", "image/webp"],
    maxBytes: 10 * 1024 * 1024,
    label: "PNG, JPEG or WebP images (up to 10 MB each, max 15 images)",
  },
} as const;

export const MIME_EXT: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export function fileTypeForMime(mime: string): "pdf" | "image" | null {
  if ((FILE_RULES.pdf.mimes as readonly string[]).includes(mime)) return "pdf";
  if ((FILE_RULES.image.mimes as readonly string[]).includes(mime)) return "image";
  return null;
}

/** Checks declared type and size. Returns an error message, or null when fine. */
export function checkFileMeta(mime: string, size: number): string | null {
  const type = fileTypeForMime(mime);
  if (!type) return "Only PDF, PNG, JPEG and WebP files are allowed.";
  if (!Number.isFinite(size) || size <= 0) return "The file is empty.";
  if (size > FILE_RULES[type].maxBytes) {
    return `That file is too large. Maximum for this type: ${FILE_RULES[type].label}.`;
  }
  return null;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const PATH_RE = new RegExp(`^courses/(${UUID})/(${UUID})\\.(pdf|png|jpg|webp)$`);

/** Storage paths are ALWAYS generated here, never taken from a file name. */
export function buildStoragePath(courseId: string, mime: string): string | null {
  const ext = MIME_EXT[mime];
  if (!ext) return null;
  return `courses/${courseId}/${crypto.randomUUID()}.${ext}`;
}

export function isValidStoragePath(path: string, courseId: string): boolean {
  const m = PATH_RE.exec(path);
  return !!m && m[1] === courseId.toLowerCase();
}

/** Looks at the first bytes of a file to confirm what it really is. */
export function sniffMime(b: Uint8Array): string | null {
  const ascii = (from: number, len: number) =>
    String.fromCharCode(...Array.from(b.slice(from, from + len)));
  if (ascii(0, 5) === "%PDF-") return "application/pdf";
  if (b.length >= 8 && b[0] === 0x89 && ascii(1, 3) === "PNG" && b[4] === 0x0d && b[5] === 0x0a) {
    return "image/png";
  }
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return "image/webp";
  return null;
}

/** https only; no credentials; returns the normalised URL. */
export function validateExternalUrl(raw: unknown): { ok: true; url: string } | { ok: false; error: string } {
  const text = cleanText(raw);
  if (!text) return { ok: false, error: "Enter the link address." };
  if (text.length > 2048) return { ok: false, error: "That link is too long." };
  if (/\s/.test(text)) return { ok: false, error: "The link cannot contain spaces." };
  let parsed: URL;
  try {
    parsed = new URL(text);
  } catch {
    return { ok: false, error: "Enter a full link starting with https://" };
  }
  if (parsed.protocol !== "https:") return { ok: false, error: "Only secure https:// links are allowed." };
  if (parsed.username || parsed.password) return { ok: false, error: "Links containing a username or password are not allowed." };
  if (!parsed.hostname.includes(".")) return { ok: false, error: "Enter a valid website address." };
  return { ok: true, url: parsed.toString() };
}

/** For rendering: returns the URL only if it is a safe https link. */
export function safeHttpsUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const r = validateExternalUrl(value);
  return r.ok ? r.url : null;
}

export function validateResourceText(raw: { title: unknown; description: unknown }):
  | { ok: true; value: { title: string; description: string | null } }
  | { ok: false; fieldErrors: FieldErrors } {
  const fieldErrors: FieldErrors = {};
  const title = cleanText(raw.title);
  if (title.length < TITLE_MIN) fieldErrors.title = `Title must be at least ${TITLE_MIN} characters.`;
  else if (title.length > TITLE_MAX) fieldErrors.title = `Title must be at most ${TITLE_MAX} characters.`;
  const description = cleanText(raw.description);
  if (description.length > DESCRIPTION_MAX) {
    fieldErrors.description = `Description must be at most ${DESCRIPTION_MAX} characters.`;
  }
  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };
  return { ok: true, value: { title, description: description || null } };
}

export function formatBytes(bytes: number | null | undefined): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Turns a resource title into a safe download file name (no path characters, ASCII only). */
export function safeFileName(title: string, fallback = "resource"): string {
  const cleaned = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 ._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, 80)
    .trim();
  return cleaned || fallback;
}

export const TYPE_LABEL: Record<ResourceType, string> = {
  pdf: "PDF",
  image: "Image",
  url: "Link",
};