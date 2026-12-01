// Central AdSense configuration. These are public identifiers, not secrets.
// Nothing is invented here: until you set real values, ads stay completely off.

const CLIENT_RE = /^ca-pub-\d{10,20}$/;
const SLOT_RE = /^\d{6,20}$/;

function pick(value: string | undefined, re: RegExp): string | null {
  const v = (value ?? "").trim();
  return re.test(v) ? v : null;
}

/** Publisher ID, e.g. ca-pub-1234567890123456. Also used for ads.txt and the verification meta tag. */
export const adsenseClientId = pick(process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID, CLIENT_RE);

/** Ad-unit ID of the responsive banner (digits only). */
export const adsenseBannerSlot = pick(process.env.NEXT_PUBLIC_ADSENSE_BANNER_SLOT, SLOT_RE);

/**
 * Master switch. Ads are only served when this is exactly "true".
 * Keep it off until Google has approved the site, even if the publisher ID is already set
 * (the ID alone is still needed for ads.txt and site verification).
 */
export const adsenseEnabled = process.env.NEXT_PUBLIC_ADSENSE_ENABLED === "true";

/** True only when ads are switched on AND both identifiers are valid. */
export const adsConfigured = adsenseEnabled && !!adsenseClientId && !!adsenseBannerSlot;