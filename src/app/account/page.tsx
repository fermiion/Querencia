"use client";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import Link from "next/link";
import { Navbar } from "@/components/layout/Navbar";
import { WritingEditor } from "@/components/thoughts/WritingEditor";
import { account, auth, enabled, providers, useAccount } from "@/context/Account";

const button = "rounded-xl border border-border-subtle bg-bg-elevated px-4 py-3 hover:border-terracotta disabled:opacity-60";
const panel = "rounded-2xl border border-border-subtle p-5 space-y-4";
const message = (e:unknown)=>e instanceof Error ? e.message : "Please try again.";

export default function AccountPage(){
  const session = useAccount();
  return <div className="min-h-screen bg-bg-primary text-text-primary">
    <Navbar/>
    <main id="main-content" className="mx-auto max-w-2xl px-5 py-14 space-y-6">
      <h1 className="font-serif text-4xl">{session ? "My thoughts" : "Your quiet space"}</h1>
      {!enabled ? <Link href="/">Continue anonymously</Link> : session === undefined ? "Opening…" :
        session ? <Library key={session.user.id} session={session}/> : <Login/>}
    </main>
  </div>;
}

function Login(){
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  async function login(provider:"google"|"apple"){
    if (!auth || busy) return;
    setBusy(true);
    const redirectTo = location.origin+"/account";
    try {
      const {error} = await auth.signInWithOAuth({provider,options:{redirectTo}});
      if (error) throw error;
    } catch(e){ setNotice(message(e)); }
    finally { setBusy(false); }
  }
  return <section className={panel}>
    <p>Keep your writing together across devices. Your account links to your posts privately. Readers see only your words.</p>
    <div className="grid gap-3">
      {(["google","apple"] as const).filter(p=>providers.includes(p)).map(p=>
        <button key={p} disabled={busy} className={button} onClick={()=>login(p)}>Continue with {{google:"Google",apple:"Apple"}[p]}</button>)}
    </div>
    <p role="status">{notice}</p>
    <Link className="block text-center text-terracotta" href="/">Continue anonymously</Link>
  </section>;
}

type Item = {id?:string;thought_id?:string;content?:string;thoughts?:{content:string};status?:string;created_at:string;reactions_count?:Record<string,number>};
function Library({session}:{session:Session}){
  const [tab,setTab] = useState("posts");
  const [page,setPage] = useState(0);
  const [revision,refresh] = useState(0);
  const [items,setItems] = useState<Item[]|null>(null);
  const [error,setError] = useState("");
  const [editing,setEditing] = useState<Item|null>(null);
  const [busy,setBusy] = useState(false);
  useEffect(()=>{
    let active=true;
    account(session,tab,{page}).then(rows=>{if(active)setItems(rows);})
      .catch(e=>{if(active)setError(message(e));});
    return ()=>{active=false;};
  },[session,tab,page,revision]);
  function view(name:string,index=0){
    setItems(null);setTab(name);setPage(index);setError("");refresh(v=>v+1);
  }
  async function remove(action:string,id?:string){
    const deleting = action==="deleteAccount";
    if(deleting ? prompt("Permanently delete your account, posts, saved drafts and bookmarks? Type DELETE to confirm.")!=="DELETE" :
      !confirm("Remove this "+(tab==="bookmarks"?"bookmark":tab==="posts"?"thought":"draft")+"?")) return;
    setBusy(true);
    try {
      await account(session,action,{id,confirm:deleting?"DELETE":undefined});
      if(deleting) await auth?.signOut({scope:"local"});
      else view(tab,items?.length===1 ? Math.max(0,page-1):page);
    } catch(e){setError(message(e));} finally {setBusy(false);}
  }
  if(editing) return <>
    <button className={button} onClick={()=>{if(confirm("Leave this copy? Unsaved edits will be lost."))setEditing(null);}}>Back to drafts</button>
    <WritingEditor initialText={editing.content}/>
  </>;
  return <>
    <div className="flex flex-wrap gap-4 items-center justify-between">
      <Link className="text-terracotta" href="/write">Write a thought</Link>
      <button onClick={async()=>{const result=await auth?.signOut({scope:"local"});if(result?.error)setError(result.error.message);}}>Sign out</button>
    </div>
    <div className="flex flex-wrap gap-2">{["posts","drafts","bookmarks"].map(name=>
      <button key={name} disabled={busy} aria-pressed={name===tab} className={button+" capitalize aria-pressed:text-terracotta aria-pressed:border-terracotta"} onClick={()=>view(name)}>{name}</button>)}</div>
    <p role="status">{error || (items ? items.length ? "" : "Nothing here yet." : "Loading…")}</p>
    {items?.map(row=><article key={row.id||row.thought_id} className={panel}>
      <p className="text-xs text-text-secondary">{new Date(row.created_at).toLocaleDateString()} {row.status}</p>
      <p className="whitespace-pre-wrap break-words">{row.content??row.thoughts?.content}</p>
      {row.reactions_count && <p className="text-sm text-text-secondary">Support received · {Object.entries(row.reactions_count).map(([k,v])=>k.replaceAll("_"," ")+" "+v).join(" · ")}</p>}
      <div className="flex gap-4 text-sm text-terracotta">
        {tab==="drafts" && <button onClick={()=>setEditing(row)}>Edit a copy</button>}
        <button disabled={busy} onClick={()=>remove(tab==="drafts"?"deleteDraft":tab==="posts"?"deletePost":"unbookmark",row.id||row.thought_id)}>{tab==="bookmarks"?"Remove bookmark":"Delete"}</button>
      </div>
    </article>)}
    <div className="flex justify-between">
      {page>0 && <button onClick={()=>view(tab,page-1)}>Previous</button>}
      {items?.length===10 && <button onClick={()=>view(tab,page+1)}>Next</button>}
    </div>
    <button className="text-sm text-text-secondary underline" disabled={busy} onClick={()=>remove("deleteAccount")}>Delete account</button>
  </>;
}
