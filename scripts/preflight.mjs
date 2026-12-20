import { createClient } from "@supabase/supabase-js";

const env = process.env;
const problems = [];
let url;
try {
  url = new URL(env.NEXT_PUBLIC_SUPABASE_URL);
  if (url.protocol !== "https:" || url.username || url.password || url.href !== url.origin + "/") throw new Error();
} catch {
  problems.push("Set NEXT_PUBLIC_SUPABASE_URL to the HTTPS project origin.");
}
if (!env.SUPABASE_SERVICE_ROLE_KEY?.trim()) problems.push("Missing SUPABASE_SERVICE_ROLE_KEY.");
for (const key of ["ADMIN_SECRET_KEY", "RATE_LIMIT_SECRET"]) {
  if ((env[key]?.trim().length ?? 0) < 32) problems.push(key + " needs at least 32 random characters.");
}
const secrets = [env.ADMIN_SECRET_KEY, env.RATE_LIMIT_SECRET, env.SUPABASE_SERVICE_ROLE_KEY].filter(Boolean);
if (new Set(secrets).size !== secrets.length) problems.push("Use independent secrets.");
if (Object.entries(env).some(([key, value]) => key.startsWith("NEXT_PUBLIC_") && secrets.includes(value))) {
  problems.push("A server secret appears in public configuration. Remove it and rotate the affected credential.");
}
if (env.QUERENCIA_ALLOW_LOCAL_STORE === "1") problems.push("Disable the local store before launch.");
if (!env.TRUSTED_CLIENT_IP_HEADER) console.warn("Visitor rate limits are shared. Configure a proxy-overwritten single-IP header if available.");
else if (!/^[a-z0-9-]+$/i.test(env.TRUSTED_CLIENT_IP_HEADER)) problems.push("Invalid proxy header name.");

const accounts = Boolean(env.NEXT_PUBLIC_AUTH_PROVIDERS);
if (accounts && (!env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_") ||
    env.NEXT_PUBLIC_AUTH_PROVIDERS.split(",").some(name=>!["google","apple"].includes(name.trim())))) {
  problems.push("Check the Supabase publishable key and configured account providers.");
}
if (!problems.length) {
  const db = createClient(url.origin, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, redirect: "error", signal: AbortSignal.timeout(10000) }) },
  });
  for (const [table, columns] of Object.entries({
    thoughts: "id,status,published_at,deletion_token_hash,content_hash,reactions_count" + (accounts ? ",owner_id" : ""),
    ...(accounts ? {account_drafts:"id,owner_id,content,created_at", account_bookmarks:"owner_id,thought_id,created_at"} : {}),
    reports: "id,thought_id,status", reactions: "id,reaction_type",
    moderation_events: "id,decision", request_rate_limits: "bucket_key,expires_at",
  })) {
    try {
      const { error } = await db.from(table).select(columns, { head: true }).limit(1);
      if (error) problems.push("Could not verify " + table + ". Check credentials and migrations.");
    } catch {
      problems.push("Database unreachable.");
      break;
    }
  }
}
if (problems.length) {
  for (const problem of problems) console.error(problem);
  process.exitCode = 1;
} else console.log("Production settings and database table access verified.");
