import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  dbCheckRateLimit,
  dbClearRateLimit,
  dbCreateSession,
  dbGetUserByUsername,
  dbWriteAuditLog,
} from "@/lib/supabase/server";
import { DUMMY_PASSWORD_HASH, verifyPassword } from "@/lib/auth/password";
import {
  buildSessionCookieConfig,
  createSessionToken,
  SESSION_TTL_SECONDS,
} from "@/lib/auth/session";
import { getServerEnv } from "@/lib/env";
import { assertSameOrigin, getClientIpHash, safeErrorLog } from "@/lib/security/http";

const loginSchema = z.object({
  username: z.string().trim().min(2, "Informe o usuário").max(64),
  password: z.string().min(4, "Informe a senha").max(128),
});

export async function POST(request: NextRequest) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Origem da requisição não autorizada." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  try {
    const ipHash = getClientIpHash(request);
    const ipLimit = await dbCheckRateLimit({
      bucketKey: `login:ip:${ipHash}`,
      maxHits: 10,
      windowSeconds: 300,
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) } }
      );
    }

    const normalizedUsername = parsed.data.username.toLowerCase();
    const userLimit = await dbCheckRateLimit({
      bucketKey: `login:user:${normalizedUsername}`,
      maxHits: 8,
      windowSeconds: 900,
    });
    if (!userLimit.allowed) {
      return NextResponse.json(
        { error: "Muitas tentativas para este usuário. Aguarde alguns minutos." },
        { status: 429, headers: { "Retry-After": String(userLimit.retryAfterSeconds) } }
      );
    }

    const user = await dbGetUserByUsername(parsed.data.username);
    const passwordMatches = user
      ? verifyPassword(parsed.data.password, user.password_hash)
      : verifyPassword(parsed.data.password, DUMMY_PASSWORD_HASH);

    if (!user || !user.is_active || !passwordMatches) {
      await dbWriteAuditLog({
        actorUserId: user?.id ?? null,
        action: "auth.login_failed",
        targetType: "user",
        targetId: user?.id ?? normalizedUsername,
        ipHash,
        metadata: { reason: "invalid_credentials" },
      });
      return NextResponse.json({ error: "Usuário ou senha inválidos." }, { status: 401 });
    }

    await dbClearRateLimit(`login:user:${normalizedUsername}`);

    const sessionUser = {
      userId: user.id,
      username: user.username,
      displayName: user.display_name,
      role: user.role,
    };

    const jti = randomUUID();
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
    await dbCreateSession({
      jti,
      userId: user.id,
      sessionVersion: user.session_version,
      expiresAt,
    });

    await dbWriteAuditLog({
      actorUserId: user.id,
      action: "auth.login_success",
      targetType: "session",
      targetId: jti,
      ipHash,
    });

    const { SESSION_SECRET } = getServerEnv();
    const token = createSessionToken(sessionUser, SESSION_SECRET, {
      jti,
      sessionVersion: user.session_version,
    });
    const response = NextResponse.json({
      user: sessionUser,
      redirectTo: user.role === "director" ? "/resumo" : "/orcamento",
    });

    response.cookies.set(buildSessionCookieConfig(token));
    return response;
  } catch (err) {
    safeErrorLog("login", err);
    return NextResponse.json({ error: "Falha ao autenticar no servidor." }, { status: 500 });
  }
}
