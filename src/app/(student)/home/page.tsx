import { Clock, Info, AtSign, ListChecks, Mail, PlayCircle, Share2 } from "lucide-react";
import { ShareButton } from "@/components/learning/share-button";
import { Suspense } from "react";
import { AnnouncementsPanel } from "@/components/announcements-panel";
import { requireUser } from "@/lib/auth";
import Link from "next/link";


// Shown only on this signed-in page. It is not on the public landing or About page.
const SUPPORT_EMAIL = "pkroshansahib@gmail.com";
const INSTAGRAM_URL = "https://www.instagram.com/em_rounds_with_pk?hvrq=MTB1YWV4MWN5dXlmZg%3D%3D&utm_source=qr";

function HomeSection({
  title,
  icon,
  empty,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  empty?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="surface-card">
      <h2
        className="section-title"
        style={{ fontSize: "1.1rem", display: "flex", gap: "0.5rem", alignItems: "center" }}
      >
        {icon} {title}
      </h2>
      <div style={{ marginTop: "0.6rem" }}>
        {children ?? <p className="muted-copy">{empty}</p>}
      </div>
    </section>
  );
}

function InstagramIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

export default async function HomePage() {
  const { supabase } = await requireUser();
  return (
    <>
      <h1 className="page-title">Welcome back</h1>
      <p className="muted-copy">Take a moment, then..</p>

      <div
        className="relief-card"
        role="img"
        aria-label="A circle slowly expanding and shrinking to guide a calm breath"
      >
        <div className="breathe-circle" aria-hidden />
        <p className="relief-text">Breathe in… and out.</p>
      </div>

      <Suspense fallback={null}>
        <AnnouncementsPanel supabase={supabase} />
      </Suspense>

      <div className="card-grid">
        {/**<HomeSection title="Suggested QBank" icon={<ListChecks size={20} aria-hidden />}
          empty="Suggested practice questions will appear here." /> 
        <HomeSection title="Suggested video" icon={<PlayCircle size={20} aria-hidden />}
          empty="A lecture picked for you will appear here." />
        <HomeSection title="Recent video" icon={<Clock size={20} aria-hidden />}
          empty="Lectures you watch will appear here." />**/}
        <HomeSection title="About" icon={<Info size={20} aria-hidden />}>
          <p className="muted-copy" style={{ marginBottom: "0.75rem" }}>
            Learn more about EM ROUNDS with PK.
          </p>
          <Link href="/about" className="secondary-button">
            About EM ROUNDS
          </Link>
        </HomeSection>

        <HomeSection title="Share" icon={<Share2 size={20} aria-hidden />}>
          <p className="muted-copy" style={{ marginBottom: "0.75rem" }}>
            Know a colleague who would benefit?
          </p>
          <ShareButton />
        </HomeSection>

        <HomeSection title="Instagram" icon={<InstagramIcon size={20} aria-hidden />}>
          <p className="muted-copy" style={{ marginBottom: "0.75rem" }}>
            Follow for quick EM pearls and updates.
          </p>
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="secondary-button"
          >
            @em_rounds_with_pk
          </a>
        </HomeSection>

        <HomeSection title="Contact" icon={<Mail size={20} aria-hidden />}>
          <p className="muted-copy" style={{ marginBottom: "0.75rem" }}>
            Have any issues? Email Me.
          </p>
          <a
            href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("EM ROUNDS query")}`}
            className="text-link"
            style={{ wordBreak: "break-all" }}
          >
            {SUPPORT_EMAIL}
          </a>
        </HomeSection>
      </div>
    </>
  );
}