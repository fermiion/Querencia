import React from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { EyeOff, KeyRound, Database, Lock } from "lucide-react";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-bg-primary text-text-primary">
      <Navbar />

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-[63rem] w-full mx-auto px-4 sm:px-6 py-12 sm:py-20 space-y-12">
        {/* Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-terracotta-muted/50 border border-terracotta/20 text-xs font-semibold uppercase tracking-wider text-terracotta">
            <Lock className="w-3.5 h-3.5" />
            <span>Data Ethics &amp; Transparency</span>
          </div>

          <h1 className="font-serif text-3xl sm:text-5xl font-normal text-text-primary">
            Privacy Policy
          </h1>

          <p className="text-sm sm:text-base text-text-secondary max-w-xl mx-auto font-light leading-relaxed">
            Privacy is the foundation of Querencia. We do not monetize your emotions, harvest your
            identity, or build advertising dossiers on your vulnerabilities.
          </p>
        </div>

        {/* Core Commitments */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="rounded-2xl bg-bg-surface border border-border-subtle p-6 space-y-3">
            <EyeOff className="w-6 h-6 text-terracotta" />
            <h3 className="font-serif text-lg font-medium text-text-primary">
              Optional accounts, no public profiles
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              Browsing and sharing require no account. If you sign in, Supabase Auth processes your email and provider details. Your account ID links to your posts, bookmarks and saved draft copies in our database. Readers cannot see this link. Sign out on shared devices. Deleting your account removes linked posts, bookmarks and drafts from the active database. Guest posts remain separate. Published thoughts are public, so avoid including names, contact details, or details that could identify you or others.
            </p>
          </div>

          <div className="rounded-2xl bg-bg-surface border border-border-subtle p-6 space-y-3">
            <KeyRound className="w-6 h-6 text-sage" />
            <h3 className="font-serif text-lg font-medium text-text-primary">
              Cryptographic Deletion
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              When you submit as a guest, your browser receives a random secret key. We only store its
              cryptographic one-way hash (SHA-256). This tab remembers guest keys in session storage when available. Anyone using the tab can access them. Forget them on the removal page. Signed-in sessions persist in browser storage until you sign out or the session expires.
            </p>
          </div>

          <div className="rounded-2xl bg-bg-surface border border-border-subtle p-6 space-y-3">
            <Database className="w-6 h-6 text-terracotta" />
            <h3 className="font-serif text-lg font-medium text-text-primary">
              Zero Targeted Advertising
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              We never sell your written reflections, license data to third-party ad brokers, or use
              commercial behavioral tracking pixels.
            </p>
          </div>
        </div>

        {/* Detailed Sections */}
        <div className="rounded-3xl bg-bg-surface border border-border-subtle p-8 sm:p-12 space-y-8 text-sm text-text-secondary leading-relaxed">
          <div className="space-y-3">
            <h2 className="font-serif text-2xl text-text-primary font-medium">
              1. What Information Is Collected
            </h2>
            <p>
              When you submit a thought, we store the text content of your thought, the timestamp of
              submission, the default category, and the cryptographic hash of your deletion
              credential. We do not store cookies for tracking or user identification.
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="font-serif text-2xl text-text-primary font-medium">
              2. Technical Infrastructure &amp; Abuse Prevention
            </h2>
            <p>
              Anonymity to other visitors does not mean the underlying server infrastructure processes
              zero technical metadata. To protect against malicious bots, automated spam, and distributed
              denial-of-service attacks, incoming web requests process basic technical headers and IP
              addresses from a configured trusted proxy header. For rate-limiting, the app uses temporary keyed digests rather than raw IP addresses. If shared rate limiting is enabled, the database stores short-lived pseudonymous counters; expired counters are periodically cleaned up. Hosting providers may also process or log request metadata.
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="font-serif text-2xl text-text-primary font-medium">
              3. Drafts and Deletion
            </h2>
            <p>
              For guests, drafts are saved in this browser until you clear them or share them. Turn off “Save drafts on this device” in the editor to remove the saved draft and stop saving future drafts. Others with access to the same browser profile may be able to read them. After sharing as a guest, save your deletion key somewhere private. Use it to remove the thought from the active service. Copies made by readers or retained in backups may still exist.
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="font-serif text-2xl text-text-primary font-medium">
              4. Data Retention &amp; Security
            </h2>
            <p>
              Use an HTTPS connection when sharing. Moderators can review flagged submissions and reports. Public feeds omit deletion credentials and moderation records.
            </p>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
