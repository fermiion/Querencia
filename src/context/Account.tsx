"use client";
import { createClient, type Session } from "@supabase/supabase-js";
import { createContext, useContext, useState, useEffect, type ReactNode } from "react";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
import { enabled } from "@/lib/accountConfig";
export { enabled, providers } from "@/lib/accountConfig";
export const auth = enabled && typeof window !== "undefined" ?
  createClient(url!,key!,{auth:{flowType:"pkce"}}).auth : null;

const Account = createContext<Session|null|undefined>(undefined);
export const useAccount = () => useContext(Account);
export function AccountProvider({children}:{children:ReactNode}) {
  const [session,setSession] = useState<Session|null|undefined>(enabled ? undefined : null);
  useEffect(()=>{
    if (!auth) return;
    const {data} = auth.onAuthStateChange((_,next)=>setSession(next));
    return ()=>data.subscription.unsubscribe();
  },[]);
  return <Account.Provider value={session}>{children}</Account.Provider>;
}

export async function account(session:Session, action:string, fields:object = {}) {
  const res = await fetch("/api/account",{method:"POST",headers:{
    Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"
  },body:JSON.stringify({action,...fields})});
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Please try again.");
  return data.items;
}

export function SaveBookmark({id}:{id:string}) {
  const session = useAccount();
  return session ? <BookmarkButton key={session.user.id+id} session={session} id={id}/> : null;
}
function BookmarkButton({id,session}:{id:string;session:Session}) {
  const [label,setLabel] = useState("Bookmark");
  return <button type="button" className="text-sm text-terracotta hover:underline py-2"
    disabled={label==="Saving…" || label==="Bookmarked"} onClick={async()=>{
      setLabel("Saving…");
      try { await account(session,"bookmark",{id}); setLabel("Bookmarked"); }
      catch { setLabel("Retry bookmark"); }
    }}>{label}</button>;
}
