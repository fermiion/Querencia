import assert from "node:assert/strict";
import { NextRequest } from "next/server";

async function run() {
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL:"https://example.invalid",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_test",
    NEXT_PUBLIC_AUTH_PROVIDERS:"google",
    SUPABASE_SERVICE_ROLE_KEY:"test-only",
    RATE_LIMIT_SECRET:""
  });
  const owner = crypto.randomUUID();
  const other = crypto.randomUUID();
  const id = crypto.randomUUID();
  let last: Request | undefined;
  global.fetch = async (input, init) => {
    const req = new Request(input,init);
    if (req.url.endsWith("/auth/v1/user")) {
      assert.equal(req.headers.get("authorization"), "Bearer test");
      return Response.json({id:owner,role:"authenticated"});
    }
    last = req;
    if (req.method==="POST") return Response.json({...await req.clone().json(),id});
    return Response.json([]);
  };
  const account = await import("../src/app/api/account/route");
  const feed = await import("../src/app/api/thoughts/route");
  const request = (action:string) => new NextRequest("https://example.invalid/api/account",{
    method:"POST",headers:{Authorization:"Bearer test","Content-Type":"application/json"},
    body:JSON.stringify({action,id,owner_id:other,content:"A quiet morning."})
  });
  for (const action of ["posts","drafts","bookmarks","deletePost","deleteDraft","unbookmark"]) {
    const res = await account.POST(request(action));
    assert.equal(res.status,200,action);
    const params = new URL(last!.url).searchParams;
    assert.equal(params.get("owner_id"),"eq."+owner);
    if (last!.method==="DELETE") assert.equal(params.get(action==="unbookmark"?"thought_id":"id"),"eq."+id);
  }
  assert.equal((await account.POST(request("saveDraft"))).status,200);
  assert.equal((await last!.json()).owner_id,owner);
  const post = await feed.POST(request("post"));
  assert.equal(post.status,201);
  assert.equal((await last!.json()).owner_id,owner);
  const receipt = await post.json();
  assert(!("deletionToken" in receipt) && !("owner_id" in receipt.thought));
  console.log("Account ownership and public response checks passed.");
}
run().catch(e=>{console.error(e);process.exitCode=1;});
