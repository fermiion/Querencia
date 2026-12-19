import { cookies } from "next/headers";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const ADMIN_SESSION_SECONDS = 60 * 60 * 8;
export const COOKIE_NAME = "querencia_admin_token";

function getAdminSecret(): string | undefined {
  const secret = process.env.ADMIN_SECRET_KEY;
  // Reject missing, short, and legacy credentials.
  return secret && secret.trim().length >= 32 ? secret : undefined;
}

function signature(payload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(`querencia:admin-session:${payload}`).digest();
}

export function generateAdminToken(): string {
  const secret = getAdminSecret();
  if (!secret) throw new Error("Admin authentication is disabled.");
  const expires = Date.now() + ADMIN_SESSION_SECONDS * 1000;
  const payload = `${expires}.${randomBytes(16).toString("hex")}`;
  return `${payload}.${signature(payload, secret).toString("hex")}`;
}

export function verifyAdminToken(token: string): boolean {
  const secret = getAdminSecret();
  if (!secret || !/^\d{13}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(token)) return false;
  const [expires, nonce, mac] = token.split(".");
  return Number(expires) > Date.now() &&
    timingSafeEqual(Buffer.from(mac, "hex"), signature(`${expires}.${nonce}`, secret));
}

export async function isUserAdmin(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  return Boolean(token && verifyAdminToken(token));
}

export function checkAdminPasscode(passcode: unknown): boolean {
  const secret = getAdminSecret();
  if (!secret || typeof passcode !== "string" || passcode.length > 1024) return false;
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(passcode), hash(secret));
}
