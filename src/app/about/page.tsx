import { BackButton } from "@/components/back-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "About",
  description: "About EM ROUNDS with PK, an emergency medicine education platform.",
};

export default async function AboutPage() {
 const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  const isSignedIn = !!claims?.claims?.sub;

  return (
    <main className="app-shell flex flex-col">
      <header className="site-header mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-7">
        <a href="/" className="brand text-xl">
          EM ROUNDS <span className="brand-accent">with PK</span>
        </a>
        <ThemeToggle />
      </header>

      <section className="mx-auto w-full px-6 py-10" style={{ maxWidth: "44rem" }}>
        <BackButton fallbackHref="/" />

        <p className="eyebrow" style={{ marginTop: "1rem" }}>About</p>
        <h1 className="page-title" style={{ marginTop: "0.5rem" }}>
          Emergency medicine education, made structured.
        </h1>

        <p className="body-copy mt-5">
          EM ROUNDS with PK is an educational initiative by Dr. Roshan PK. It is built
          to help medical students, interns and doctors learn emergency medicine in a
          clear, organised and practical way.
        </p>

        <div className="surface-card mt-8">
          <h2 className="section-title" style={{ fontSize: "1.1rem" }}>What you’ll find here</h2>
          <ul className="muted-copy mt-3" style={{ paddingLeft: "1.1rem", lineHeight: 1.8 }}>
            <li>Structured video lectures on emergency medicine topics.</li>
            <li>A MCQ question bank to practise and test your understanding.</li>
            <li>A free content library available to every signed-in learner.</li>
            <li>Lifetime access to the full learning platform with a one-time purchase.</li>
          </ul>
        </div>

        <div className="surface-card mt-6">
          <h2 className="section-title" style={{ fontSize: "1.1rem" }}>Who it is for</h2>
          <p className="muted-copy mt-3">
            MBBS students, interns, residents and consultants who want to strengthen
            their emergency care knowledge and build confidence.
          </p>
        </div>

        <div className="surface-card mt-6">
          <h2 className="section-title" style={{ fontSize: "1.1rem" }}>A note on use</h2>
          <p className="muted-copy mt-3">
            Content is for education only. It does not replace clinical judgement,
            local protocols or supervision by a qualified senior.
          </p>
        </div>

        {!isSignedIn && (
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <a href="/signup" className="primary-button">Create your account</a>
            <a href="/login" className="secondary-button">Sign in</a>
          </div>
        )}
      </section>

      <footer className="site-footer mt-auto px-6 py-6 text-center text-xs">
        © 2026 EM ROUNDS with PK. All rights reserved.
      </footer>
    </main>
  );
}
