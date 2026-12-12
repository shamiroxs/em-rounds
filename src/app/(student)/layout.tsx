import { Suspense } from "react";
import Link from "next/link";
import { Toaster } from "sonner";
import { requireUser } from "@/lib/auth";
import { getAdEligibility } from "@/lib/ads/eligibility";
import { AdBanner } from "@/components/ads/ad-banner";
import { ThemeToggle } from "@/components/theme-toggle";
import { BottomNav, TopNav } from "@/components/student-nav";
import { CircleUser } from "lucide-react";
import { StethoscopeLoader } from "@/components/stethoscope-loader";

// Checks the login inside a Suspense boundary, then shows the page.
async function AuthGate({ children }: { children: React.ReactNode }) {
  // Ad eligibility is computed on the server for THIS request and THIS user, in
  // parallel with the login check. A failed check means "no ads".
  const [, ads] = await Promise.all([requireUser(), getAdEligibility()]);
  return (
    <>
      {ads.eligible && <AdBanner clientId={ads.clientId} slot={ads.bannerSlot} />}
      {children}
    </>
  );
}

function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="skeleton" style={{ height: "2rem", width: "50%" }} />
      <div className="card-grid">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton" style={{ height: "14rem" }} />
        ))}
      </div>
    </div>
  );
}

export default function StudentLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="app-shell">
      <header className="app-header">
        <Link href="/learn" className="brand">
          EM ROUNDS <span className="brand-accent">with PK</span>
        </Link>
        <Suspense fallback={<nav className="nav-links" aria-label="Main" />}>
          <TopNav />
        </Suspense>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <ThemeToggle />
          <Link 
            href="/account" 
            aria-label="Account" 
            title="Account"
            className="icon-btn" // match your ThemeToggle styling
            >
            <CircleUser size={28} strokeWidth={1.75} />
            </Link>
        </div>
      </header>
      <main className="page-container">
        <Suspense fallback={<StethoscopeLoader />}>
          <AuthGate>{children}</AuthGate>
        </Suspense>
      </main>
      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
      <Toaster richColors position="top-center" />
    </div>
  );
}