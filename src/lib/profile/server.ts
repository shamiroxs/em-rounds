import { createAdminClient } from "@/lib/supabase/admin";
import { getMissingProfileFields, PROFILE_SELECT, type MissingField } from "./validation";

/**
 * Loads the profile for an ALREADY-VERIFIED user id (from the Supabase session)
 * and reports which required fields are missing or invalid.
 * Fails closed: on any read error it returns { ok: false } and callers must
 * not continue to payment.
 */
export async function checkProfileCompleteness(
  userId: string,
): Promise<{ ok: true; missing: MissingField[] } | { ok: false }> {
  const admin = createAdminClient();
  if (!admin) return { ok: false };
  const { data, error } = await admin
    .from("profiles")
    .select(PROFILE_SELECT)
    .eq("id", userId)
    .maybeSingle();
  if (error) return { ok: false };
  return { ok: true, missing: getMissingProfileFields(data) };
}
