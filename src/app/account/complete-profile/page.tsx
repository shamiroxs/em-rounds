import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { BackButton } from "@/components/back-button";
import { ProfileForm } from "@/components/profile/profile-form";
import { CHECKOUT_PATH, safeInternalPath } from "@/lib/profile/redirect";
import { getMissingProfileFields, PROFILE_SELECT } from "@/lib/profile/validation";

export const instant = false;

export const metadata = { title: "Complete your profile" };

export default async function CompleteProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next: rawNext } = await searchParams;
  const { supabase, userId, claims } = await requireUser();

  // Only same-origin relative paths survive; anything else becomes the default.
  const next = safeInternalPath(rawNext, CHECKOUT_PATH);

  const { data: profile } = await supabase
    .from("profiles")
    .select(PROFILE_SELECT)
    .eq("id", userId)
    .maybeSingle();

  const missing = getMissingProfileFields(profile);
  if (missing.length === 0) {
    // Nothing left to complete: continue to the purchase flow (or the account page
    // if the visitor arrived here without a return destination).
    redirect(rawNext ? next : "/account");
  }

  const email = typeof claims.email === "string" ? claims.email : "";

  return (
    <main className="app-shell">
      <header className="site-header mx-auto flex max-w-5xl items-center justify-between px-5 py-6">
        <Link href="/home" className="brand">EM ROUNDS <span className="brand-accent">with PK</span></Link>
        <SignOutButton />
      </header>
      <section className="mx-auto px-5 py-10" style={{ maxWidth: "36rem" }}>
        <BackButton fallbackHref="/account" />
        <p className="eyebrow" style={{ marginTop: "1rem" }}>Before you pay</p>
        <h1 className="mt-3 text-3xl font-bold">Complete your profile</h1>
        <p className="muted-copy mt-3 text-sm" style={{ display: "flex", gap: "0.5rem" }}>
          <ShieldCheck size={18} aria-hidden style={{ flexShrink: 0, marginTop: "0.15rem" }} />
          <span>
            We need a few details before lifetime access can be purchased. They are used for your
            purchase record and for contacting you about your account or payment, and are never
            shown to other learners.
          </span>
        </p>

        <div className="surface-card mt-6" role="status">
          <p className="text-sm font-semibold">Still needed</p>
          <ul className="muted-copy mt-2 text-sm" style={{ paddingLeft: "1.1rem", lineHeight: 1.7 }}>
            {missing.map((m) => (
              <li key={m.field}>
                {m.label}
                {m.reason === "invalid" ? " (the saved value needs correcting)" : ""}
              </li>
            ))}
          </ul>
        </div>

        <div className="surface-card mt-6">
          <ProfileForm
            email={email}
            next={next}
            submitLabel="Save and continue to checkout"
            initial={{
              displayName: profile?.display_name ?? "",
              phoneCountryCode: profile?.phone_country_code ?? "",
              phoneNumber: profile?.phone_number ?? "",
              specialty: profile?.specialty ?? "",
              institute: profile?.institute ?? "",
            }}
          />
        </div>
      </section>
    </main>
  );
}
