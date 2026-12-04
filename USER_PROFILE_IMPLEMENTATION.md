# User Profile Enhancement & Mandatory Profile Completion

> **Status: code written, NOT executed.** No lint, type-check, build, migration or
> runtime test has been run for this change (by instruction). Section 9 lists what
> you need to run.

## 1. Fields and validation

Stored on the existing `public.profiles` table (no second profile system):

| Column | Rule |
|---|---|
| `display_name` (existing) | 2–100 chars after trim; DB cap 120 (NOT VALID, new writes only) |
| `phone_country_code` | `+` and 1–3 digits, first digit 1–9 (e.g. `+91`) |
| `phone_number` | national digits only, 4–14; code + number 8–15 digits (E.164 limit) |
| `specialty` | free text, 2–100 chars |
| `institute` | free text, 2–150 chars |

Extra application rules (`src/lib/profile/validation.ts`):
- Spaces, dashes, dots and brackets are stripped from numbers; `00`/`+` prefixes on the code are normalised.
- A single leading trunk `0` is removed from the national number (not for `+39`, Italy).
- `+91` requires a 10-digit mobile number starting 6–9.
- Control characters are rejected; whitespace is collapsed.

The same functions run in the browser (quick feedback) and on the server (authority).
The DB `CHECK` constraints enforce format and length even for direct PostgREST calls.

## 2. Migration — `supabase/migrations/00018_profile_contact_fields.sql`

- Adds the four nullable columns (nullable so existing users are unaffected).
- Adds CHECK constraints (format, pairing, length).
- **Replaces the table-level `UPDATE` grant** on `profiles` with a column-level grant
  limited to `display_name, avatar_url, phone_country_code, phone_number, specialty, institute`.
  RLS policies are unchanged (`profiles_update_self` still requires `id = auth.uid()`).
- Updates `handle_new_auth_user()` to copy the new fields from signup metadata **only if valid**
  (signup metadata is client-controlled, so invalid values are dropped, never trusted).
- Earlier migrations are untouched. **Not applied anywhere.**

## 3. Registration (`src/components/auth/auth-form.tsx`)

Signup now has phone (country code + number), specialty and institute, all required, with
per-field accessible errors (`aria-invalid`, `aria-describedby`, `role="alert"`).
Values go in `options.data`; the trigger stores them. Login/forgot/reset modes are unchanged.

## 4. Account page (`/account`)

New "Your profile" card with `ProfileForm`: name, read-only email, phone, specialty, institute.
Saving calls the server action `updateProfile` (`src/app/actions/profile.ts`):
- user id comes only from the verified session (`requireUser`); form `id` fields are ignored;
- only the five fields are written, through the user's own Supabase client, so RLS and the column grant apply;
- if a very old account has no profile row, it is created with the session-derived id.

## 5. Mandatory checkout enforcement

1. **UI/page:** `/checkout` (server component) loads the profile; if incomplete it redirects to
   `/account/complete-profile?next=<return>`. Paid users see "You have lifetime access" first and are never prompted.
2. **API (authoritative):** `POST /api/payments/create-order` calls `checkProfileCompleteness(session user id)`
   before any order or Razorpay call. Incomplete → `403 { code: "profile_incomplete", missing, redirectTo }`.
   Read failure → `503` (fails closed). The request body is not used.
3. **Button:** `CheckoutButton` handles that 403 by sending the user to the completion page.
4. **Return:** after saving, the user is returned to `/checkout`.

Stored values are re-validated with the same rules, so a present-but-malformed value still counts as incomplete.

`/api/payments/verify`, webhooks, reconciliation and entitlement code are **not modified**.
Profile edits never touch existing orders.

**Open redirect:** `safeInternalPath` accepts only same-origin relative paths (no `//`, no `\`, no
control characters, parsed against a dummy origin); anything else falls back to `/checkout`.

## 6. Existing users

Nothing is forced. Their profile columns are `NULL`; sign-in, learning, Free Library, Question Bank and
entitlements are unchanged. They are prompted only when starting a purchase, and can edit at `/account` any time.
Nothing is auto-filled. Google sign-in users have no signup form, so they are also asked at checkout.

## 7. Files

New: `supabase/migrations/00018_profile_contact_fields.sql`, `src/lib/profile/{validation,redirect,server}.ts`,
`src/app/actions/profile.ts`, `src/components/profile/profile-form.tsx`, `src/app/account/complete-profile/page.tsx`.
Changed: `src/components/auth/auth-form.tsx`, `src/app/account/page.tsx`, `src/app/(student)/checkout/page.tsx`,
`src/components/payments/checkout-button.tsx`, `src/app/api/payments/create-order/route.ts`.

## 8. Privacy notes

- Phone/specialty/institute are never logged or put in audit messages by this code.
- Existing policy `profiles_read_self_or_admin` lets admins read profiles; that now includes these fields. Students cannot read others'.
- The Admin Dashboard was not changed and does not display the new fields.

## 9. Tests

**None executed.** To run:
- `npm run lint`, `npx tsc --noEmit`, `npm run build`.
- Manual checklist: signup with each field blank/invalid; `+91 98765 43210`, `+44 7911 123456`, `+1 415 555 0132`, bad numbers;
  existing user login; `/account` open with empty profile; checkout redirect; save returns to `/checkout`;
  `curl -X POST /api/payments/create-order` with an incomplete session → 403; complete → order created;
  try `supabase.from('profiles').update({ id: otherId })` / another user's row → blocked;
  try updating `user_roles`/`entitlements` → blocked; paid user keeps access; verify/webhook for an in-flight order after editing the profile; dark mode + 375px width.

## 10. Limitations

- Phone validation is rule-based (no libphonenumber, to avoid a new dependency); country-specific numbering beyond India is length-checked only.
- Phone is not OTP-verified.
- Country-code suggestions are a short list; any valid code may be typed.
- Google sign-in users are not asked at signup, only at checkout.
- Razorpay is not pre-filled with the phone number.
