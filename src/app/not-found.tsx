import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main-content" tabIndex={-1} className="m-auto max-w-lg space-y-6 px-6 py-16 text-center">
      <p className="text-sm text-text-muted">Querencia · 404</p>
      <h1 className="font-serif text-4xl">We couldn’t find this page.</h1>
      <div className="flex items-center justify-center gap-6">
        <Link href="/" className="rounded-xl bg-terracotta px-5 py-3 text-bg-primary">Return home</Link>
        <Link href="/safety" className="underline">Find support</Link>
      </div>
    </main>
  );
}
