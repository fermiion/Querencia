const allowed = ["google","apple"];
export const providers = (process.env.NEXT_PUBLIC_AUTH_PROVIDERS || "").split(",").map(x=>x.trim());
export const enabled = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_") &&
  providers.some(p=>allowed.includes(p)));
