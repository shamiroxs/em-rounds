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

      <section className="surface-card" style={{ marginTop: "1rem" }}>
        <h2 className="section-title" style={{ fontSize: "1.05rem", marginBottom: "0.75rem" }}>
          More &amp; Connect
        </h2>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: "0.75rem",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
            <span className="muted-copy" style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
              <Info size={16} aria-hidden />
              About PK
            </span>
            <Link href="/about" className="secondary-button">
              About EM ROUNDS
            </Link>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
            <span className="muted-copy" style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
              <Share2 size={16} aria-hidden />
              Colleagues
            </span>
            <ShareButton />
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
            <span className="muted-copy" style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
              <AtSign size={16} aria-hidden />
              Instagram
            </span>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="secondary-button"
            >
              @em_rounds_with_pk
            </a>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
            <span className="muted-copy" style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}>
              <Mail size={16} aria-hidden />
              Support
            </span>
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("EM ROUNDS query")}`}
              className="text-link"
              style={{ wordBreak: "break-all", fontSize: "0.9rem" }}
            >
              {SUPPORT_EMAIL}
            </a>
          </div>
        </div>
      </section>
    </>
  );
}