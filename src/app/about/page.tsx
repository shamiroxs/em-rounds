import Link from "next/link";
import { Suspense } from "react";
import { BackButton } from "@/components/back-button";
import { ThemeToggle } from "@/components/theme-toggle";
import AboutAuthActions from "@/components/auth/about-auth-actions";
import AboutBackButton from "@/components/about-back-button";

export const metadata = {
  title: "About",
  description:
    "A note from Dr. Roshan P K, Founder of EM ROUNDS with PK — an emergency medicine education platform.",
};

const LEARNING_FORMATS = [
  "High-Yield Flashcards",
  "Visual Carousels",
  "Video Lectures",
  "MCQs",
];

export default function AboutPage() {
  return (
    <main className="app-shell flex flex-col">
      <header className="site-header mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-7">
        <Link href="/" className="brand text-xl">
          EM ROUNDS <span className="brand-accent">with PK</span>
        </Link>
        <ThemeToggle />
      </header>

      <section
        className="mx-auto w-full px-6 py-10 sm:py-12"
        style={{ maxWidth: "46rem" }}
      >
        <Suspense fallback={null}>
          <AboutBackButton />
        </Suspense>

        <p className="eyebrow" style={{ marginTop: "1.25rem" }}>
          About
        </p>
        <h1 className="page-title" style={{ marginTop: "0.5rem" }}>
          A Note from the Creator
        </h1>

        <article className="surface-card mt-7 space-y-5 p-6 sm:p-8">
          <div className="flex flex-row items-center gap-4 border-b border-current/10 pb-5">
            <img
              src="/roshan.jpg"
              alt="Dr. Roshan P K"
              className="h-18 w-18 shrink-0 rounded-full border border-current/15 object-cover object-top"
            />
            <div className="min-w-0">
              <h2 className="section-title text-xl font-semibold">
                Dr. Roshan P K
              </h2>
              <p className="muted-copy mt-1 text-sm font-medium">
                Founder – EM ROUNDS with PK
              </p>
            </div>
          </div>

          <p className="body-copy font-medium">
            Welcome to EM ROUNDS with PK!
          </p>

          <p className="body-copy leading-relaxed">
            As an Emergency Medicine physician, Assistant Professor, and
            educator, I have always believed that learning Emergency Medicine
            should be structured, practical, and accessible to everyone involved
            in patient care.
          </p>

          <p className="body-copy leading-relaxed">
            Through my clinical experience and academic journey, I realised the
            importance of having reliable, simplified, and well-organised
            learning resources that can be easily accessed whenever needed. This
            inspired me to create EM ROUNDS with PK.
          </p>

          <div className="space-y-3 pt-1">
            <p className="body-copy leading-relaxed">
              My vision is to build a learning platform that brings together
              high-yield educational flashcards, visual carousels, video
              lectures, MCQs, and other valuable learning resources under one
              roof.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {LEARNING_FORMATS.map((item) => (
                <span
                  key={item}
                  className="muted-copy rounded-full border border-current/15 px-3 py-1 text-xs font-medium"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>

          <p className="body-copy leading-relaxed">
            Whether you are a medical student, resident, medical officer, or
            consultant, I hope this platform helps you strengthen your knowledge,
            improve clinical understanding, and approach emergency situations
            with greater confidence.
          </p>

          <p className="body-copy leading-relaxed">
            I have created this platform with one simple goal: to make Emergency
            Medicine education more structured, practical, and accessible.
          </p>

          <p className="body-copy leading-relaxed">
            Thank you for being part of this learning journey. I hope EM ROUNDS
            with PK becomes a valuable companion in your professional growth.
          </p>

          <p className="body-copy font-medium">Happy Learning!</p>

          <div className="border-t border-current/10 pt-5">
            <p className="body-copy font-semibold">Dr. Roshan P K</p>
            <p className="muted-copy mt-1 text-sm leading-relaxed">
              Founder, EM ROUNDS with PK
              <br />
              Assistant Professor, Emergency Medicine
              <br />
              Government Medical College, Thiruvananthapuram
            </p>
          </div>
        </article>

        <div className="mt-6">
          <Suspense fallback={null}>
            <AboutAuthActions />
          </Suspense>
        </div>
      </section>

      <footer className="site-footer mt-auto px-6 py-6 text-center text-xs">
        © 2026 EM ROUNDS with PK. All rights reserved.
      </footer>
    </main>
  );
}