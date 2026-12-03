import crypto from "node:crypto";
import type { Context } from "@netlify/functions";
import { getDb } from "./db.mts";

const SESSION_COOKIE_NAME = "ch09_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export interface TeacherAccountSetting {
  id: string;
  passwordHash: string;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, "hex");
  const actual = crypto.scryptSync(password, salt, 32);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export async function getTeacherAccount(): Promise<TeacherAccountSetting> {
  const db = getDb();
  const rows = await db.sql<{ value: TeacherAccountSetting }>`
    SELECT value FROM settings WHERE key = ${"teacher_account"} LIMIT 1
  `;
  if (rows.length > 0 && rows[0].value?.id && rows[0].value?.passwordHash) {
    return rows[0].value;
  }
  const fallback: TeacherAccountSetting = {
    id: "pair",
    passwordHash: "ch09nknupair2026:654d4b66beb4ea94539890a1b13149c696e2551b53271ba1ab87fc41d9551d0a",
  };
  await db.sql`
    INSERT INTO settings (key, value)
    VALUES (${"teacher_account"}, ${JSON.stringify(fallback)}::jsonb)
    ON CONFLICT (key) DO NOTHING
  `;
  return fallback;
}

async function getSessionSecret(): Promise<string> {
  const envSecret = typeof Netlify !== "undefined" ? Netlify.env.get("ADMIN_SESSION_SECRET") : undefined;
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  const db = getDb();
  const rows = await db.sql<{ value: { secret?: string } }>`
    SELECT value FROM settings WHERE key = ${"session_secret"} LIMIT 1
  `;
  if (rows.length > 0 && rows[0].value?.secret) {
    return rows[0].value.secret;
  }
  const generated = crypto.randomBytes(32).toString("hex");
  await db.sql`
    INSERT INTO settings (key, value)
    VALUES (${"session_secret"}, ${JSON.stringify({ secret: generated })}::jsonb)
    ON CONFLICT (key) DO NOTHING
  `;
  const confirmed = await db.sql<{ value: { secret: string } }>`
    SELECT value FROM settings WHERE key = ${"session_secret"} LIMIT 1
  `;
  return confirmed[0]?.value?.secret || generated;
}

export async function createSessionToken(teacherId: string): Promise<string> {
  const secret = await getSessionSecret();
  const payload = {
    id: teacherId,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
  return `${payloadB64}.${sig}`;
}

export async function verifySessionToken(token: string | undefined): Promise<{ id: string } | null> {
  if (!token || !token.includes(".")) return null;
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) return null;
  try {
    const secret = await getSessionSecret();
    const expectedSig = crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (!payload?.id || typeof payload.exp !== "number") return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return { id: String(payload.id) };
  } catch {
    return null;
  }
}

export async function getAuthenticatedTeacher(req: Request, context: Context): Promise<{ id: string } | null> {
  let token = context.cookies.get(SESSION_COOKIE_NAME);
  if (!token) {
    const authHeader = req.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    }
  }
  return verifySessionToken(token);
}

export function setSessionCookie(context: Context, req: Request, token: string): void {
  const isHttps = req.url.startsWith("https://");
  context.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "Lax",
    secure: isHttps,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(context: Context): void {
  context.cookies.delete({
    name: SESSION_COOKIE_NAME,
    path: "/",
  });
}
