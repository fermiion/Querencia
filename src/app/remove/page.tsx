"use client";

import { receipts, forget } from "@/lib/guestKeys";
import { useEffect, useState, type FormEvent } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { KeyRound } from "lucide-react";

export default function RemovePage() {
  const [recent,setRecent] = useState<ReturnType<typeof receipts>>([]);
  useEffect(()=>{
    const frame = requestAnimationFrame(()=>setRecent(receipts()));
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const [key, setKey] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [removed, setRemoved] = useState(false);

  async function remove(event: FormEvent) {
    event.preventDefault();
    if (!confirmed || pending) return;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/thoughts/remove", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deletionToken: key.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      forget(key.trim());
      setRecent(receipts());
      setRemoved(true);
      setKey("");
      setConfirmed(false);
      setMessage("Your thought has been removed from the active service.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not remove your thought. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary text-text-primary">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="flex-1 w-full max-w-xl mx-auto px-4 py-12 sm:py-20">
        <div className="rounded-3xl bg-bg-surface border border-border-subtle p-6 sm:p-9 space-y-5">
          <KeyRound className="w-7 h-7 text-terracotta" aria-hidden="true" />
          <h1 className="font-serif text-3xl text-text-primary">Remove your thought.</h1>
          <p className="text-sm text-text-secondary leading-relaxed">
            Your words are yours. Use the private deletion key you received when sharing, whether your thought is published or awaiting review.
          </p>
          {recent.length>0 && <div className="space-y-2 text-sm">
            <p>Guest posts from this tab</p>
            {recent.map(entry=><button key={entry.token} disabled={pending} type="button"
              className="block text-terracotta underline" onClick={()=>{
                setKey(entry.token);setConfirmed(false);setRemoved(false);setMessage("");
              }}>Use key from {new Date(entry.time).toLocaleString()}</button>)}
            <button disabled={pending} onClick={()=>{
              if(confirm("Forget saved keys? Keep a separate copy to remove posts later.")){
                forget();setRecent(receipts());setKey("");setConfirmed(false);
              }
            }}>Forget keys in this tab</button>
          </div>}
          {message && <p role={removed ? "status" : "alert"} className="p-3 rounded-xl bg-bg-elevated text-sm">{message}</p>}
          {!removed && <form onSubmit={remove} className="space-y-5">
            <label className="block space-y-2 text-sm">
              <span>Private deletion key</span>
              <input type="password" required autoComplete="off" value={key}
                onChange={(event) => {setKey(event.target.value);setConfirmed(false);}} disabled={pending}
                className="w-full rounded-xl bg-input-bg border border-border-strong p-3 font-mono text-sm" />
            </label>
            <label className="flex items-start gap-3 text-sm text-text-secondary">
              <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)}
                disabled={pending} className="mt-1 accent-terracotta" />
              <span>I understand that this removes my thought from Querencia. Copies made by readers or retained in backups may still exist.</span>
            </label>
            <button type="submit" disabled={!confirmed || !key.trim() || pending}
              className="w-full rounded-xl bg-terracotta text-bg-primary font-semibold py-3 disabled:opacity-50">
              {pending ? "Removing…" : "Remove my thought"}
            </button>
          </form>}
        </div>
      </main>
      <Footer />
    </div>
  );
}
