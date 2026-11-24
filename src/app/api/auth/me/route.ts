import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  buildSessionCookieConfig,
  createSessionToken,
  getCurrentSession,
  getCurrentSessionMeta,
  SESSION_TTL_SECONDS,
} from "@/lib/auth/session";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { getServerEnv } from "@/lib/env";
import {
  dbCheckRateLimit,
  dbCreateSession,
  dbGetUserByUsername,
  dbUpdateUserPassword,
  dbWriteAuditLog,
} from "@/lib/supabase/server";
import { assertSameOrigin, getClientIpHash, safeErrorLog } from "@/lib/security/http";
import { validateStrongPassword } from "@/lib/security/validation";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(4).max(128),
  newPassword: z.string().min(10, "A nova senha deve ter pelo menos 10 caracteres.").max(128),
});

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    return NextResponse.json({ user: session });
  } catch (err) {
    safeErrorLog("auth_me", err);
    return NextResponse.json({ error: "Falha ao validar sessão." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Origem da requisição não autorizada." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo inválido." }, { status: 400 });
  }

  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  if (parsed.data.newPassword === parsed.data.currentPassword) {
    return NextResponse.json(
      { error: "A nova senha deve ser diferente da senha atual." },
      { status: 400 }
    );
  }

  const strengthError = validateStrongPassword(parsed.data.newPassword);
  if (strengthError) {
    return NextResponse.json({ error: strengthError }, { status: 400 });
  }

  try {
    const meta = await getCurrentSessionMeta();
    if (!meta) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const limit = await dbCheckRateLimit({
      bucketKey: `pwchange:${meta.user.userId}`,
      maxHits: 6,
      windowSeconds: 900,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Muitas tentativas de alteração de senha. Tente novamente mais tarde." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      );
    }

    const ipHash = getClientIpHash(request);
    const user = await dbGetUserByUsername(meta.user.username);
    if (!user || !user.is_active || !verifyPassword(parsed.data.currentPassword, user.password_hash)) {
      await dbWriteAuditLog({
        actorUserId: meta.user.userId,
        action: "auth.password_change_failed",
        targetType: "user",
        targetId: meta.user.userId,
        ipHash,
      });
      return NextResponse.json({ error: "Senha atual incorreta." }, { status: 400 });
    }

    const newVersion = await dbUpdateUserPassword(user.id, hashPassword(parsed.data.newPassword));
    if (newVersion === null) {
      return NextResponse.json({ error: "Não foi possível atualizar a senha." }, { status: 500 });
    }

    const newJti = randomUUID();
    const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
    await dbCreateSession({
      jti: newJti,
      userId: user.id,
      sessionVersion: newVersion,
      expiresAt,
    });

    await dbWriteAuditLog({
      actorUserId: user.id,
      action: "auth.password_changed",
      targetType: "session",
      targetId: newJti,
      ipHash,
    });

    const { SESSION_SECRET } = getServerEnv();
    const newToken = createSessionToken(meta.user, SESSION_SECRET, {
      jti: newJti,
      sessionVersion: newVersion,
    });

    const response = NextResponse.json({ ok: true });
    response.cookies.set(buildSessionCookieConfig(newToken));
    return response;
  } catch (err) {
    safeErrorLog("password_change", err);
    return NextResponse.json({ error: "Falha ao atualizar a senha no servidor." }, { status: 500 });
  }
}
