"use client";

import Link from "next/link";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main id="main-content" tabIndex={-1} className="m-auto max-w-lg space-y-5 px-6 py-16 text-center">
      <h1 className="font-serif text-4xl">Something went wrong.</h1>
      <p role="alert" className="text-text-secondary">If you were writing, check your draft before sharing again.</p>
      <div className="flex items-center justify-center gap-6">
        <button className="rounded-xl bg-terracotta px-5 py-3 text-bg-primary" onClick={() => retry()}>Try again</button>
        <Link href="/pause" className="underline">Take a break</Link>
      </div>
    </main>
  );
}
