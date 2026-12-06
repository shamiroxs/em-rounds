import { BackButton } from "@/components/back-button";
import { createClient } from "@/lib/supabase/server";

export default async function AboutBackButton() {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getClaims();

  const isSignedIn =
    !error && typeof data?.claims?.sub === "string";

  return <BackButton fallbackHref={isSignedIn ? "/home" : "/"} />;
}