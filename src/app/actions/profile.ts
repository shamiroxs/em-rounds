"use server";

import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { safeInternalPath } from "@/lib/profile/redirect";
import {
  validateProfileInput,
  type ProfileFieldErrors,
} from "@/lib/profile/validation";

export type UpdateProfileResult =
  | { ok: true; redirectTo: string | null }
  | { ok: false; error?: string; fieldErrors?: ProfileFieldErrors };

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/**
 * Updates the signed-in user's own profile.
 *
 * - The user id comes ONLY from the verified session; any "id"/"user_id" field
 *   in the form is ignored.
 * - Only the five self-service fields are ever written. Roles, entitlements,
 *   orders and every other column are untouched.
 * - Values are re-validated here regardless of browser validation.
 * - Nothing personal is logged.
 */
export async function updateProfile(formData: FormData): Promise<UpdateProfileResult> {
  const { supabase, userId } = await requireUser();

  const parsed = validateProfileInput({
    displayName: field(formData, "displayName"),
    phoneCountryCode: field(formData, "phoneCountryCode"),
    phoneNumber: field(formData, "phoneNumber"),
    specialty: field(formData, "specialty"),
    designation: field(formData, "designation"),
    institute: field(formData, "institute"),
  });
  if (!parsed.ok) return { ok: false, fieldErrors: parsed.errors };

  const v = parsed.value;
  const update = {
    display_name: v.displayName,
    phone_country_code: v.phoneCountryCode,
    phone_number: v.phoneNumber,
    specialty: v.specialty,
    designation: v.designation,
    institute: v.institute,
  };

  // Runs as the user, so RLS (profiles_update_self) and the column-level grant apply.
  const { data: updated, error } = await supabase
    .from("profiles")
    .update(update)
    .eq("id", userId)
    .select("id");

  if (error) return { ok: false, error: "Could not save your profile. Please try again." };

  if (!updated || updated.length === 0) {
    // Very old accounts may have no profile row. Users have no INSERT policy,
    // so create it with the trusted, session-derived id.
    const admin = createAdminClient();
    if (!admin) return { ok: false, error: "Could not save your profile. Please try again." };
    const { error: insertError } = await admin
      .from("profiles")
      .upsert({ id: userId, ...update }, { onConflict: "id" });
    if (insertError) return { ok: false, error: "Could not save your profile. Please try again." };
  }

  const rawNext = field(formData, "next");
  const redirectTo = rawNext ? safeInternalPath(rawNext, "") || null : null;
  return { ok: true, redirectTo };
}
