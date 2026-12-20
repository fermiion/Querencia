import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAccount } from "@/lib/accountAuth";
import { supabaseServer } from "@/lib/supabase";
import { InvalidRequest, isUuid, readJsonObject } from "@/lib/requestValidation";
import { consumeRequestBudget } from "@/lib/requestRateLimit";

export async function POST(request: NextRequest) {
  const reply = (body: object, status = 200) => NextResponse.json(body, {status, headers: {"Cache-Control":"private, no-store"}});
  try {
    const user = await requireAccount(request);
    const db = supabaseServer!;
    const owner_id = user.id;
    if ((await consumeRequestBudget("account:"+createHash("sha256").update(owner_id).digest("hex"), 60, 60000)).limited)
      return reply({error:"Please wait a minute."},429);
    const {action,id,content,confirm,page = 0} = await readJsonObject(request,650000);
    if (typeof page !== "number" || !Number.isSafeInteger(page) || page < 0 || page > 100000)
      throw new InvalidRequest("Invalid page.");
    const start = page * 10;
    if (action === "posts" || action === "drafts" || action === "bookmarks") {
      const query = action === "posts" ? db.from("thoughts").select("id,content,status,reactions_count,created_at")
        : action === "drafts" ? db.from("account_drafts").select("id,content,created_at")
        : db.from("account_bookmarks").select("thought_id,created_at,thoughts!inner(content,status)").eq("thoughts.status","published");
      const {data} = await query.eq("owner_id",owner_id).order("created_at",{ascending:false}).range(start,start+9).throwOnError();
      return reply({items:data});
    }
    if (action === "deleteAccount" && confirm === "DELETE") {
      // Use the authentication event in this verified session, not a refresh timestamp.
      const jwt = request.headers.get("authorization")!.split(".")[1];
      const claims = JSON.parse(Buffer.from(jwt,"base64url").toString());
      if (!claims.amr?.some((a:{timestamp:number;method:string}) =>
        a.method === "oauth" && a.timestamp > Date.now()/1000-600))
        return reply({error:"Sign out and sign back in, then delete within ten minutes."},403);
      const {error} = await db.auth.admin.deleteUser(owner_id);
      if (error) throw error;
    } else if (action === "saveDraft" && typeof content === "string" && content.trim() && content.length <= 100000) {
      await db.from("account_drafts").insert({owner_id,content}).throwOnError();
    } else if (isUuid(id) && action === "bookmark") {
      await db.from("thoughts").select("id").eq("id",id).eq("status","published").single().throwOnError();
      const {error} = await db.from("account_bookmarks").insert({owner_id,thought_id:id});
      if (error && error.code !== "23505") throw error;
    } else if (isUuid(id) && (action === "deletePost" || action === "deleteDraft" || action === "unbookmark")) {
      const table = action === "deletePost" ? "thoughts" : action === "deleteDraft" ? "account_drafts" : "account_bookmarks";
      await db.from(table).delete().eq("owner_id",owner_id).eq(action === "unbookmark" ? "thought_id" : "id",id).throwOnError();
    } else throw new InvalidRequest("Invalid account request.");
    return reply({success:true});
  } catch (e) {
    return e instanceof InvalidRequest ? reply({error:e.message},e.status) : reply({error:"Could not complete that action. Please try again."},503);
  }
}
