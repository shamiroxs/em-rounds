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

const tileStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: "0.45rem",
  padding: "0.75rem 0.5rem",
  borderRadius: "10px",
  textDecoration: "none",
  textAlign: "center",
};

export default async function HomePage() {
  const { supabase } = await requireUser();

  return (
    <>
      <h1 className="page-title">Welcome back</h1>
      <p className="muted-copy" style={{ marginBottom: "0.75rem" }}>
        Take a moment, then..
      </p>

      <div
        className="relief-card"
        role="img"
        aria-label="A circle slowly expanding and shrinking to guide a calm breath"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.85rem",
          padding: "0.75rem 1rem",
          minHeight: "unset",
        }}
      >
        <div
          className="breathe-circle"
          aria-hidden
          style={{ width: "28px", height: "28px", flexShrink: 0 }}
        />
        <p className="relief-text" style={{ margin: 0 }}>
          Breathe in… and out.
        </p>
      </div>

      <Suspense fallback={null}>
        <AnnouncementsPanel supabase={supabase} />
      </Suspense>

      <section className="surface-card" style={{ marginTop: "1rem" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
            gap: "0.5rem",
            alignItems: "stretch",
          }}
        >
          {/* 1. About */}
          <Link href="/about" className="secondary-button" style={tileStyle}>
            <Info size={20} aria-hidden />
            <span style={{ fontSize: "0.82rem", lineHeight: 1.2 }}>About</span>
          </Link>

          {/* 2. Share */}
          <div className="secondary-button" style={tileStyle}>
            <Share2 size={20} aria-hidden />
            <div style={{ fontSize: "0.82rem", lineHeight: 1.2 }}>
              <ShareButton />
            </div>
          </div>

          {/* 3. Instagram */}
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="secondary-button"
            style={tileStyle}
          >
            <InstagramIcon size={20} />
            <span style={{ fontSize: "0.82rem", lineHeight: 1.2 }}>Instagram</span>
          </a>

          {/* 4. Contact */}
          <a
            href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("EM ROUNDS query")}`}
            className="secondary-button"
            style={tileStyle}
            title={SUPPORT_EMAIL}
          >
            <Mail size={20} aria-hidden />
            <span style={{ fontSize: "0.82rem", lineHeight: 1.2 }}>Email</span>
          </a>
        </div>
      </section>
    </>
  );
}