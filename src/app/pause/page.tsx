import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/common/Logo";

export const metadata: Metadata = { title: "Take a break — Querencia" };

export default function PausePage() {
  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen grid place-items-center px-6 py-12">
      <div className="max-w-lg text-center space-y-8">
        <Logo size="lg" href="" />
        <div className="space-y-4">
          <h1 className="font-serif text-4xl sm:text-5xl text-text-primary leading-tight">You can pause here.</h1>
          <p className="text-base sm:text-lg text-text-secondary leading-relaxed">
            You don&apos;t have to read, write, or explain anything right now.
            Take as much time as you need.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link href="/" className="rounded-xl border border-border-strong px-5 py-3 text-sm text-text-primary">Return when you&apos;re ready</Link>
          <Link href="/safety" className="rounded-xl px-5 py-3 text-sm text-terracotta underline">Find support</Link>
        </div>
      </div>
    </main>
  );
}
