import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { adsConfigured, adsenseBannerSlot, adsenseClientId } from "@/lib/ads/config";

export type AdEligibility =
  | { eligible: true; clientId: string; bannerSlot: string }
  | { eligible: false };

const NOT_ELIGIBLE: AdEligibility = { eligible: false };

/**
 * Pure decision rule (easy to test). Fails SAFE: whenever the answer is unclear,
 * the result is "no ads", so a paying user can never be shown ads by mistake.
 */
export function decideAdEligibility(input: {
  configured: boolean;
  claimsError: boolean;
  userId: string | null;
  rpcError: boolean;
  hasPlatformAccess: unknown;
}): boolean {
  if (!input.configured) return false;
  if (input.claimsError) return false; // cannot identify the visitor reliably
  if (!input.userId) return true; // signed-out visitor
  if (input.rpcError) return false; // cannot confirm entitlement: no ads
  if (typeof input.hasPlatformAccess !== "boolean") return false; // unexpected answer: no ads
  return input.hasPlatformAccess === false; // only users WITHOUT an active lifetime entitlement
}

/**
 * Server-only. The authoritative source is the existing database function
 * has_platform_access() (active, started, non-expiring PLATFORM entitlement),
 * called with the signed-in user's own session. Nothing sent by the browser is used.
 * Wrapped in React cache(): one check per request, never shared between users or requests.
 * NEVER wrap this in "use cache" or any shared cache.
 */
export const getAdEligibility = cache(async (): Promise<AdEligibility> => {
  try {
    if (!adsConfigured || !adsenseClientId || !adsenseBannerSlot) return NOT_ELIGIBLE;

    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();
    const sub = data?.claims?.sub;
    const userId = typeof sub === "string" && sub ? sub : null;

    let rpcError = false;
    let hasAccess: unknown = null;
    if (userId && !error) {
      const result = await supabase.rpc("has_platform_access");
      rpcError = !!result.error;
      hasAccess = result.data;
    }

    const eligible = decideAdEligibility({
      configured: true,
      claimsError: !!error,
      userId,
      rpcError,
      hasPlatformAccess: hasAccess,
    });
    return eligible ? { eligible: true, clientId: adsenseClientId, bannerSlot: adsenseBannerSlot } : NOT_ELIGIBLE;
  } catch {
    return NOT_ELIGIBLE;
  }
});