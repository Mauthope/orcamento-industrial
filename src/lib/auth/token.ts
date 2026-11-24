import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { SessionUser, UserRole } from "@/types/budget";

export const SESSION_COOKIE_NAME = "orcamento_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 horas

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface VerifiedSessionToken extends SessionUser {
  jti: string;
  sv: number;
  exp: number;
}

interface SessionPayload extends SessionUser {
  jti: string;
  sv: number;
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

export function createSessionToken(
  user: SessionUser,
  secret: string,
  options?: { jti?: string; sessionVersion?: number; nowMs?: number }
): string {
  const nowMs = options?.nowMs ?? Date.now();
  const payload: SessionPayload = {
    userId: user.userId,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    jti: options?.jti ?? randomUUID(),
    sv: options?.sessionVersion ?? 1,
    exp: Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS,
  };
  const encoded = toBase64Url(JSON.stringify(payload));
  const signature = signSegment(encoded, secret);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(
  token: string | undefined | null,
  secret: string,
  nowMs = Date.now()
): VerifiedSessionToken | null {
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
      !parsed.jti ||
      !UUID_PATTERN.test(parsed.jti) ||
      typeof parsed.sv !== "number" ||
      !Number.isInteger(parsed.sv) ||
      parsed.sv < 1 ||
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
      jti: parsed.jti,
      sv: parsed.sv,
      userId: parsed.userId,
      username: parsed.username,
      displayName: parsed.displayName,
      role: parsed.role as UserRole,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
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

export function buildClearSessionCookieConfig() {
  return {
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  };
}
