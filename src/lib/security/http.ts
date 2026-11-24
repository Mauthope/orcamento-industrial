import "server-only";
import { createHmac } from "crypto";
import { NextRequest } from "next/server";
import { getServerEnv } from "@/lib/env";
import { isSameOriginHeaders } from "@/lib/security/validation";

export function assertSameOrigin(request: NextRequest): boolean {
  return isSameOriginHeaders({
    method: request.method,
    origin: request.headers.get("origin"),
    referer: request.headers.get("referer"),
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    secFetchSite: request.headers.get("sec-fetch-site"),
  });
}

export function getClientIpHash(request: NextRequest): string {
  const rawIp =
    request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local";

  const { SESSION_SECRET } = getServerEnv();
  return createHmac("sha256", SESSION_SECRET).update(rawIp).digest("hex").slice(0, 32);
}

export function safeErrorLog(context: string, err: unknown): void {
  const detail = err instanceof Error ? err.message : "Erro interno inesperado";
  console.error(`[SecOps] ${context}: ${detail}`);
}
