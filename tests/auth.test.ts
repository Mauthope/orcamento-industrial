import { describe, expect, it } from "vitest";
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from "../src/lib/auth/password";
import { createSessionToken, verifySessionToken } from "../src/lib/auth/token";

describe("Segurança de senha e sessão HMAC", () => {
  it("gera hash scrypt único com salt e rejeita formatos inválidos", () => {
    const sampleSecret = "SenhaSinteticaDeTeste#2026";
    const hash1 = hashPassword(sampleSecret);
    const hash2 = hashPassword(sampleSecret);

    expect(hash1).not.toBe(hash2);
    expect(verifyPassword(sampleSecret, hash1)).toBe(true);
    expect(verifyPassword("SenhaIncorreta", hash1)).toBe(false);

    // Rejeição de hashes malformados, truncados ou DUMMY
    expect(verifyPassword(sampleSecret, DUMMY_PASSWORD_HASH)).toBe(false);
    expect(verifyPassword(sampleSecret, "salt:short")).toBe(false);
    expect(verifyPassword(sampleSecret, "sem-dois-pontos")).toBe(false);
    expect(verifyPassword(sampleSecret, `1234:${"z".repeat(128)}`)).toBe(false);
    expect(verifyPassword("", hash1)).toBe(false);
  });

  it("emite token assinado com jti e sv e rejeita adulteração, expiração ou campos inválidos", () => {
    const signingKey = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const now = 1_700_000_000_000;
    const jti = "11111111-2222-4333-8444-555555555555";
    const token = createSessionToken(
      {
        userId: "user-123",
        username: "diretor",
        displayName: "Diretor Industrial",
        role: "director",
      },
      signingKey,
      { jti, sessionVersion: 2, nowMs: now }
    );

    const verified = verifySessionToken(token, signingKey, now + 60_000);
    expect(verified?.role).toBe("director");
    expect(verified?.username).toBe("diretor");
    expect(verified?.jti).toBe(jti);
    expect(verified?.sv).toBe(2);

    // Adulteração do payload deve invalidar assinatura
    const [, sig] = token.split(".");
    const tampered = `${Buffer.from(
      JSON.stringify({
        jti,
        sv: 2,
        userId: "x",
        username: "diretor",
        displayName: "X",
        role: "director",
        exp: 9999999999,
      })
    ).toString("base64url")}.${sig}`;
    expect(verifySessionToken(tampered, signingKey, now + 60_000)).toBeNull();

    // Token assinado sem jti válido ou com sv <= 0 deve ser rejeitado
    const missingJti = createSessionToken(
      {
        userId: "user-123",
        username: "diretor",
        displayName: "Diretor Industrial",
        role: "director",
      },
      signingKey,
      { jti: "not-a-uuid", sessionVersion: 2, nowMs: now }
    );
    expect(verifySessionToken(missingJti, signingKey, now + 60_000)).toBeNull();

    const invalidSv = createSessionToken(
      {
        userId: "user-123",
        username: "diretor",
        displayName: "Diretor Industrial",
        role: "director",
      },
      signingKey,
      { jti, sessionVersion: 0, nowMs: now }
    );
    expect(verifySessionToken(invalidSv, signingKey, now + 60_000)).toBeNull();

    // Token expirado
    expect(verifySessionToken(token, signingKey, now + 13 * 3600 * 1000)).toBeNull();
  });
});
