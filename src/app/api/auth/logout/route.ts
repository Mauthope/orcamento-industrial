import { NextRequest, NextResponse } from "next/server";
import {
  buildClearSessionCookieConfig,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth/session";
import { getServerEnv } from "@/lib/env";
import { dbRevokeSession, dbWriteAuditLog } from "@/lib/supabase/server";
import { assertSameOrigin, getClientIpHash, safeErrorLog } from "@/lib/security/http";

export async function POST(request: NextRequest) {
  if (!assertSameOrigin(request)) {
    return NextResponse.json({ error: "Origem da requisição não autorizada." }, { status: 403 });
  }

  try {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (token) {
      const { SESSION_SECRET } = getServerEnv();
      const verified = verifySessionToken(token, SESSION_SECRET);
      if (verified) {
        await dbRevokeSession(verified.jti);
        await dbWriteAuditLog({
          actorUserId: verified.userId,
          action: "auth.logout",
          targetType: "session",
          targetId: verified.jti,
          ipHash: getClientIpHash(request),
        });
      }
    }
  } catch (err) {
    safeErrorLog("logout", err);
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(buildClearSessionCookieConfig());
  return response;
}
