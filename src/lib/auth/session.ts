import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SessionUser, UserRole } from "@/types/budget";
import { getServerEnv } from "@/lib/env";

export const SESSION_COOKIE_NAME = "orcamento_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 horas

interface SessionPayload extends SessionUser {
  exp: number;
}

function toBase64Url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function fromBase64Url(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

function signSegment(segment: string, secret: string): string {
  return createHmac("sha256", secret).update(segment).digest("base64url");
}

export function createSessionToken(user: SessionUser, secret: string, nowMs = Date.now()): string {
  const payload: SessionPayload = {
    ...user,
    exp: Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = toBase64Url(JSON.stringify(payload));
  const signature = signSegment(encoded, secret);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string | undefined | null, secret: string, nowMs = Date.now()): SessionUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const expectedSig = signSegment(encoded, secret);
  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(fromBase64Url(encoded)) as Partial<SessionPayload>;
    if (
      !parsed.userId ||
      !parsed.username ||
      !parsed.displayName ||
      (parsed.role !== "director" && parsed.role !== "operator") ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    if (parsed.exp <= Math.floor(nowMs / 1000)) {
      return null;
    }

    return {
      userId: parsed.userId,
      username: parsed.username,
      displayName: parsed.displayName,
      role: parsed.role,
    };
  } catch {
    return null;
  }
}

export async function getCurrentSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  const { SESSION_SECRET } = getServerEnv();
  return verifySessionToken(token, SESSION_SECRET);
}

export async function requireSession(): Promise<SessionUser> {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  return session;
}

export async function requireRoleSession(allowed: UserRole[]): Promise<SessionUser> {
  const session = await requireSession();
  if (!allowed.includes(session.role)) {
    redirect(session.role === "director" ? "/" : "/orcamento");
  }
  return session;
}

export function buildSessionCookieConfig(token: string) {
  return {
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
