import { NextRequest, NextResponse } from "next/server";

const SESSION_COOKIE_NAME = "orcamento_session";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ProxyTokenPayload {
  jti?: string;
  sv?: number;
  userId?: string;
  role?: "director" | "operator";
  exp?: number;
}

function base64UrlToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = base64Url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((base64Url.length + 3) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodePayload(encoded: string): ProxyTokenPayload | null {
  try {
    const bytes = base64UrlToUint8Array(encoded);
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as ProxyTokenPayload;
  } catch {
    return null;
  }
}

async function verifySessionInProxy(token: string | undefined): Promise<ProxyTokenPayload | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret || secret.length < 32) return null;

  try {
    const keyData = new TextEncoder().encode(secret);
    const key = await crypto.subtle.importKey(
      "raw",
      keyData,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const sigBytes = base64UrlToUint8Array(signature);
    const msgBytes = new TextEncoder().encode(encoded);
    const valid = await crypto.subtle.verify("HMAC", key, sigBytes, msgBytes);
    if (!valid) return null;

    const payload = decodePayload(encoded);
    if (
      !payload?.jti ||
      !UUID_PATTERN.test(payload.jti) ||
      typeof payload.sv !== "number" ||
      !Number.isInteger(payload.sv) ||
      payload.sv < 1 ||
      !payload.userId ||
      (payload.role !== "director" && payload.role !== "operator") ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/legal/") ||
    pathname.startsWith("/icons/") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionInProxy(token);

  if (pathname === "/login") {
    if (session) {
      const target = session.role === "director" ? "/resumo" : "/orcamento";
      return NextResponse.redirect(new URL(target, request.url));
    }
    return NextResponse.next();
  }

  if (!session) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Trava para o perfil Diretor: somente /resumo liberado no momento para evitar erros de preenchimento
  if (
    session.role === "director" &&
    (pathname === "/" || pathname.startsWith("/orcamento") || pathname.startsWith("/usuarios"))
  ) {
    return NextResponse.redirect(new URL("/resumo", request.url));
  }

  // Bloqueio estrito do Dashboard principal e gestão de usuários para quem não é Diretor Industrial
  if ((pathname === "/" || pathname.startsWith("/usuarios")) && session.role !== "director") {
    return NextResponse.redirect(new URL("/orcamento", request.url));
  }

  const response = NextResponse.next();
  response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  response.headers.set("Pragma", "no-cache");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest|sw\\.js|icons/).*)"],
};
