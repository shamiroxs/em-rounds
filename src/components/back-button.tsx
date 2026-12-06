import { createClient } from "@/lib/supabase/server";
import { BackButtonClient } from "./back-button-client";

export async function BackButton({
  label = "Back",
}: {
  label?: string;
}) {
  const supabase = await createClient();

  const { data, error } = await supabase.auth.getClaims();

  const isSignedIn =
    !error && typeof data?.claims?.sub === "string";

  const fallbackHref = isSignedIn ? "/home" : "/";

  return (
    <BackButtonClient
      fallbackHref={fallbackHref}
      label={label}
    />
  );
}