import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (Boolean(supabaseUrl) !== Boolean(supabaseServiceKey)) {
  throw new Error("Set both the Supabase URL and server service role key.");
}

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseServiceKey);
export const supabaseServer = supabaseUrl && supabaseServiceKey
  ? createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;
