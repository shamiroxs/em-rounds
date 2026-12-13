import { BackButton } from "@/components/back-button";
import { ThemeToggle } from "@/components/theme-toggle";

export const metadata = {
  title: "Privacy Policy",
  description: "How EM ROUNDS with PK collects, uses and protects your information.",
};

const CONTACT_EMAIL = "pkroshansahib@gmail.com";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="surface-card mt-6">
      <h2 className="section-title" style={{ fontSize: "1.1rem" }}>{title}</h2>
      <div className="muted-copy mt-3 text-sm" style={{ lineHeight: 1.75 }}>{children}</div>
    </section>
  );
}

const list = { paddingLeft: "1.1rem", marginTop: "0.5rem" } as const;

export default function PrivacyPolicyPage() {
  return (
    <main className="app-shell flex flex-col">
      <header className="site-header mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-7">
        <a href="/" className="brand text-xl">
          EM ROUNDS <span className="brand-accent">with PK</span>
        </a>
        <ThemeToggle />
      </header>

      <article className="mx-auto w-full px-6 py-10" style={{ maxWidth: "44rem" }}>
        <BackButton fallbackHref="/" />
        <p className="eyebrow" style={{ marginTop: "1rem" }}>Legal</p>
        <h1 className="page-title" style={{ marginTop: "0.5rem" }}>Privacy Policy</h1>
        <p className="muted-copy mt-2 text-sm">Last updated: 13 December 2026</p>

        <p className="body-copy mt-5">
          EM ROUNDS with PK (“we”, “us”) is an emergency medicine education platform run by
          Dr. Roshan PK. This policy explains what information we collect when you use our
          website and app, why we collect it, and the choices you have.
        </p>

        <Section title="1. Information we collect">
          <p><strong>Account information.</strong> Your email address and password when you sign
          up with email. If you sign in with Google, we receive your name, email address and
          profile picture from Google. Passwords are handled by our authentication provider and
          are stored in hashed form. We never see or store your plain password.</p>

          <p style={{ marginTop: "0.75rem" }}><strong>Profile information.</strong> Your full
          name, phone number (with country code), specialty, designation (for example MBBS
          Student, Intern/House surgeon, Junior Resident, Senior Resident or Consultant) and
          institute, college or hospital. You provide these in your profile.</p>

          <p style={{ marginTop: "0.75rem" }}><strong>Purchase information.</strong> When you buy
          lifetime access, we record the order, the payment status and reference numbers,
          the amount and any refund. Your card, UPI or bank details are entered on our payment
          partner’s secure screen. We do not receive or store them.</p>

          <p style={{ marginTop: "0.75rem" }}><strong>Learning activity.</strong> Which lectures
          you have watched or completed, your MCQ attempts and answers, and the lectures,
          questions and resources you bookmark or save.</p>

          <p style={{ marginTop: "0.75rem" }}><strong>Technical information.</strong> Basic
          information your browser or device sends when you use the service, such as IP
          address, browser type and the pages requested. Servers and our providers may keep this
          in standard logs for security and troubleshooting. We use a cookie to keep you signed
          in and your device storage to remember your light or dark theme.</p>
        </Section>

        <Section title="2. How we use your information">
          <ul style={list}>
            <li>To create and secure your account and sign you in.</li>
            <li>To provide lectures, resources and the question bank, and to save your progress.</li>
            <li>To process payments, give you access you have purchased and handle refunds.</li>
            <li>To contact you about your account, payments or your questions to us.</li>
            <li>To keep the service safe, prevent misuse and fix problems.</li>
            <li>To meet legal, accounting and tax obligations.</li>
          </ul>
          <p style={{ marginTop: "0.75rem" }}>
            We do not sell your personal information. Your profile details are not shown to other learners.
          </p>
        </Section>

        <Section title="3. Services we use">
          <p>We rely on trusted providers to run the platform. They process data on our behalf:</p>
          <ul style={list}>
            <li><strong>Supabase</strong>: authentication, database and file storage.</li>
            <li><strong>Google</strong>: optional “Sign in with Google”.</li>
            <li><strong>Razorpay</strong>: payment processing for lifetime access.</li>
            <li><strong>Mux</strong>: secure video streaming of lectures.</li>
            <li><strong>Our hosting provider</strong>: serving the website and app.</li>
          </ul>
          <p style={{ marginTop: "0.75rem" }}>
            Each provider has its own privacy policy. Some of them may process data in
            countries other than your own.
          </p>
        </Section>

        <Section title="4. Advertising and tracking">
          <p>
            We do not currently show advertising and we do not use advertising or
            behavioural-tracking cookies. If we introduce ads or analytics in future, we will
            update this policy before they are switched on.
          </p>
        </Section>

        <Section title="5. Who can see your data">
          <p>
            Your data is visible to you. Authorised administrators of EM ROUNDS with PK can
            see account, profile and purchase details where needed to run the service and
            help you. We share data with the providers above only as needed to operate the
            service, and with authorities only where the law requires it.
          </p>
        </Section>

        <Section title="6. How long we keep data">
          <p>
            We keep your account and learning data while your account is active. If you ask us to
            delete your account, we delete or anonymise your personal data. We may keep records
            we are legally required to retain, such as payment and tax records, for as long as
            the law requires.
          </p>
        </Section>

        <Section title="7. Your choices and rights">
          <ul style={list}>
            <li>View and update your name, phone number, specialty, designation and institute on the Account page.</li>
            <li>Ask for a copy of your personal data, or for correction of inaccurate data.</li>
            <li>Ask us to delete your account and associated personal data (see below).</li>
            <li>Withdraw consent for optional processing, where it applies.</li>
          </ul>
        </Section>

        <Section title="8. Deleting your account">
          <p>
            To delete your account and data, email{" "}
            <a className="text-link" href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Account deletion request")}`}>
              {CONTACT_EMAIL}
            </a>{" "}
            from the email address registered to your account, with the subject “Account deletion
            request”. We will confirm and complete the request within 30 days. Deleting your
            account ends your access, including any lifetime access you purchased, and this cannot be undone.
          </p>
        </Section>

        <Section title="9. Security">
          <p>
            We use encrypted connections (HTTPS), access controls on our database and restricted
            administrator access. No online service can be guaranteed completely secure, so
            please use a strong, unique password and keep it private.
          </p>
        </Section>

        <Section title="10. Children">
          <p>
            This service is intended for medical students and healthcare professionals. It is
            not directed at children under 13 and we do not knowingly collect their information.
            If you believe a child has given us personal data, contact us and we will delete it.
          </p>
        </Section>

        <Section title="11. Changes to this policy">
          <p>
            We may update this policy from time to time. The “Last updated” date above shows the
            latest version. If changes are significant, we will let you know in the app or by email.
          </p>
        </Section>

        <Section title="12. Contact us">
          <p>
            Questions about this policy or your data? Email{" "}
            <a className="text-link" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </p>
        </Section>
      </article>

      <footer className="site-footer mt-auto px-6 py-6 text-center text-xs">
        © 2026 EM ROUNDS with PK. All rights reserved.
      </footer>
    </main>
  );
}