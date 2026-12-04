// Same-origin relative paths only. Anything else falls back to a fixed default,
// so a user-controlled "next" value can never send someone to another site.
export function safeInternalPath(value: unknown, fallback: string): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 500) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  // eslint-disable-next-line no-control-regex
  if (value.includes("\\") || /[\u0000-\u001F\u007F]/.test(value)) return fallback;
  try {
    const base = "http://internal.invalid";
    const url = new URL(value, base);
    if (url.origin !== base) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

export const CHECKOUT_PATH = "/checkout";
export const COMPLETE_PROFILE_PATH = "/account/complete-profile";

export function completeProfileUrl(returnTo: string): string {
  return `${COMPLETE_PROFILE_PATH}?next=${encodeURIComponent(safeInternalPath(returnTo, CHECKOUT_PATH))}`;
}
