import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../src/lib/auth/password";
import { createSessionToken, verifySessionToken } from "../src/lib/auth/session";

describe("Segurança de senha e sessão HMAC", () => {
  it("gera hash scrypt único com salt e valida corretamente", () => {
    const sampleSecret = "SenhaSinteticaDeTeste#2026";
    const hash1 = hashPassword(sampleSecret);
    const hash2 = hashPassword(sampleSecret);

    expect(hash1).not.toBe(hash2);
    expect(verifyPassword(sampleSecret, hash1)).toBe(true);
    expect(verifyPassword("SenhaIncorreta", hash1)).toBe(false);
  });

  it("emite token assinado e rejeita tokens adulterados ou expirados", () => {
    const signingKey = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const now = 1_700_000_000_000;
    const token = createSessionToken(
      {
        userId: "user-123",
        username: "diretor",
        displayName: "Diretor Industrial",
        role: "director",
      },
      signingKey,
      now
    );

    const verified = verifySessionToken(token, signingKey, now + 60_000);
    expect(verified?.role).toBe("director");
    expect(verified?.username).toBe("diretor");

    // Adulteração do payload deve invalidar assinatura
    const [, sig] = token.split(".");
    const tampered = `${Buffer.from('{"userId":"x","username":"diretor","displayName":"X","role":"director","exp":9999999999}').toString("base64url")}.${sig}`;
    expect(verifySessionToken(tampered, signingKey, now + 60_000)).toBeNull();

    // Token expirado
    expect(verifySessionToken(token, signingKey, now + 13 * 3600 * 1000)).toBeNull();
  });
});
