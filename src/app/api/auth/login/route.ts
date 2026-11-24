import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dbGetUserByUsername } from "@/lib/supabase/server";
import { verifyPassword } from "@/lib/auth/password";
import { buildSessionCookieConfig, createSessionToken } from "@/lib/auth/session";
import { getServerEnv } from "@/lib/env";

const loginSchema = z.object({
  username: z.string().trim().min(2, "Informe o usuário").max(64),
  password: z.string().min(4, "Informe a senha").max(128),
});

interface RateBucket {
  count: number;
  resetAt: number;
}

const attempts = new Map<string, RateBucket>();
const MAX_ATTEMPTS = 12;
const WINDOW_MS = 5 * 60 * 1000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const bucket = attempts.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (bucket.count >= MAX_ATTEMPTS) return false;
  bucket.count += 1;
  return true;
}

export async function POST(request: NextRequest) {
  const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(clientIp)) {
    return NextResponse.json(
      { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." },
      { status: 429 }
    );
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
    const user = await dbGetUserByUsername(parsed.data.username);
    if (!user || !user.is_active || !verifyPassword(parsed.data.password, user.password_hash)) {
      return NextResponse.json({ error: "Usuário ou senha inválidos." }, { status: 401 });
    }

    const sessionUser = {
      userId: user.id,
      username: user.username,
      displayName: user.display_name,
      role: user.role,
    };

    const { SESSION_SECRET } = getServerEnv();
    const token = createSessionToken(sessionUser, SESSION_SECRET);
    const response = NextResponse.json({
      user: sessionUser,
      redirectTo: user.role === "director" ? "/" : "/orcamento",
    });

    response.cookies.set(buildSessionCookieConfig(token));
    return response;
  } catch (err) {
    console.error("Erro no login:", err);
    return NextResponse.json({ error: "Falha ao autenticar no servidor." }, { status: 500 });
  }
}
