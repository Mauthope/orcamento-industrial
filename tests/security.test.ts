import { describe, expect, it } from "vitest";
import { isSameOriginHeaders, validateStrongPassword } from "../src/lib/security/validation";

describe("Política de senha forte", () => {
  it("rejeita senhas fracas, curtas ou incompletas", () => {
    expect(validateStrongPassword("Curta1@")).not.toBeNull();
    expect(validateStrongPassword("todaminuscula123!")).not.toBeNull();
    expect(validateStrongPassword("TODAMAIUSCULA123!")).not.toBeNull();
    expect(validateStrongPassword("SemNumeroForte@")).not.toBeNull();
    expect(validateStrongPassword("SemSimboloForte123")).not.toBeNull();
    expect(validateStrongPassword("A".repeat(129) + "a1@")).not.toBeNull();
  });

  it("aceita senhas que atendem aos requisitos mínimos de complexidade", () => {
    expect(validateStrongPassword("Sintetica#2026Ok")).toBeNull();
    expect(validateStrongPassword("Industrial!987Strong")).toBeNull();
  });
});

describe("Proteção Anti-CSRF de Origem HTTP", () => {
  it("libera métodos seguros e requisições POST de mesma origem", () => {
    expect(
      isSameOriginHeaders({
        method: "GET",
        origin: "https://terceiro.example.com",
        host: "app.empresa.com",
      })
    ).toBe(true);

    expect(
      isSameOriginHeaders({
        method: "POST",
        origin: "https://app.empresa.com",
        host: "app.empresa.com",
        secFetchSite: "same-origin",
      })
    ).toBe(true);

    expect(
      isSameOriginHeaders({
        method: "PUT",
        origin: "https://orcamento.vercel.app",
        forwardedHost: "orcamento.vercel.app",
        host: "internal:3000",
        secFetchSite: "same-origin",
      })
    ).toBe(true);
  });

  it("bloqueia origem cruzada, Sec-Fetch-Site externo e Referer divergente", () => {
    expect(
      isSameOriginHeaders({
        method: "POST",
        origin: "https://atacante.example.com",
        host: "app.empresa.com",
        secFetchSite: "cross-site",
      })
    ).toBe(false);

    expect(
      isSameOriginHeaders({
        method: "PATCH",
        host: "app.empresa.com",
        secFetchSite: "cross-site",
      })
    ).toBe(false);

    expect(
      isSameOriginHeaders({
        method: "DELETE",
        referer: "https://evil.example.org/form.html",
        host: "app.empresa.com",
      })
    ).toBe(false);
  });
});
