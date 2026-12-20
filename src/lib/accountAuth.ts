import { enabled } from "./accountConfig";
import { supabaseServer } from "./supabase";
import { InvalidRequest } from "./requestValidation";

export async function requireAccount(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  const denied = new InvalidRequest("Sign in again to continue.", 401);
  if (!token || !supabaseServer || !enabled) throw denied;
  const {data, error} = await supabaseServer.auth.getUser(token);
  if (error || !data.user || data.user.is_anonymous) throw denied;
  return data.user;
}
