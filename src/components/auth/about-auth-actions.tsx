
import { createClient } from "@/lib/supabase/server";

export default async function AboutAuthActions() {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getClaims();

  const isSignedIn =
    !error && typeof data?.claims?.sub === "string";

  if (isSignedIn) {
    return null;
  }

  return (
    <div className="mt-10 flex flex-col gap-3 sm:flex-row">
      <a href="/signup" className="primary-button">
        Create your account
      </a>
      <a href="/login" className="secondary-button">
        Sign in
      </a>
    </div>
  );
}
