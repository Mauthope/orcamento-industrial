import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth/session";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { dbGetUserByUsername, dbUpdateUserPassword } from "@/lib/supabase/server";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(4),
  newPassword: z.string().min(6, "Nova senha deve ter pelo menos 6 caracteres").max(128),
});

export async function GET() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }
  return NextResponse.json({ user: session });
}

export async function PATCH(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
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

  const user = await dbGetUserByUsername(session.username);
  if (!user || !verifyPassword(parsed.data.currentPassword, user.password_hash)) {
    return NextResponse.json({ error: "Senha atual incorreta." }, { status: 400 });
  }

  const updated = await dbUpdateUserPassword(user.id, hashPassword(parsed.data.newPassword));
  if (!updated) {
    return NextResponse.json({ error: "Não foi possível atualizar a senha." }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
