import { Info, Mail, Share2 } from "lucide-react";
import { ShareButton } from "@/components/learning/share-button";
import { Suspense } from "react";
import { AnnouncementsPanel } from "@/components/announcements-panel";
import { requireUser } from "@/lib/auth";
import Link from "next/link";

// Shown only on this signed-in page. It is not on the public landing or About page.
const SUPPORT_EMAIL = "pkroshansahib@gmail.com";
const INSTAGRAM_URL =
  "https://www.instagram.com/em_rounds_with_pk?hvrq=MTB1YWV4MWN5dXlmZg%3D%3D&utm_source=qr";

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
  const mailtoHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("EM ROUNDS query")}`;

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

      <nav aria-label="Quick actions" className="quick-actions-row">
        <Link href="/about" aria-label="About EM ROUNDS" title="About" className="icon-action-btn">
          <Info size={20} aria-hidden="true" />
        </Link>

        <div className="share-icon-wrapper">
          <ShareButton />
        </div>

        <a
          href={INSTAGRAM_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Instagram (@em_rounds_with_pk)"
          title="Instagram"
          className="icon-action-btn"
        >
          <InstagramIcon size={20} />
        </a>

        <a
          href={mailtoHref}
          aria-label={`Email support (${SUPPORT_EMAIL})`}
          title="Contact"
          className="icon-action-btn"
        >
          <Mail size={20} aria-hidden="true" />
        </a>
      </nav>
    </>
  );
}