import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SessionUser, UserRole } from "@/types/budget";
import { getServerEnv } from "@/lib/env";
import { dbValidateSession } from "@/lib/supabase/server";
import {
  buildClearSessionCookieConfig,
  buildSessionCookieConfig,
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  verifySessionToken,
} from "@/lib/auth/token";

export {
  buildClearSessionCookieConfig,
  buildSessionCookieConfig,
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  verifySessionToken,
};

export interface SessionMeta {
  user: SessionUser;
  jti: string;
  sessionVersion: number;
}

export async function getCurrentSessionMeta(): Promise<SessionMeta | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const { SESSION_SECRET } = getServerEnv();
  const verified = verifySessionToken(token, SESSION_SECRET);
  if (!verified) return null;

  const liveUser = await dbValidateSession({
    jti: verified.jti,
    userId: verified.userId,
    sessionVersion: verified.sv,
  });
  if (!liveUser) return null;

  return {
    user: liveUser,
    jti: verified.jti,
    sessionVersion: verified.sv,
  };
}

export async function getCurrentSession(): Promise<SessionUser | null> {
  const meta = await getCurrentSessionMeta();
  return meta?.user ?? null;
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
