import { describe, expect, it } from "vitest";
import { authErrorMessage, onboardingErrorMessage } from "../lib/auth-errors";

describe("authErrorMessage", () => {
  it("gives a clear message for invalid credentials", () => {
    expect(
      authErrorMessage({ code: "invalid_credentials", message: "Invalid login credentials" }),
    ).toBe("E-mail ou senha incorretos. Confira os dados e tente novamente.");
  });

  it("handles email confirmation and rate limits", () => {
    expect(authErrorMessage({ code: "email_not_confirmed" })).toBe(
      "Confirme seu e-mail pelo link enviado antes de entrar.",
    );
    expect(authErrorMessage({ status: 429, code: "rate_limit_exceeded" })).toBe(
      "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.",
    );
  });
});

describe("onboardingErrorMessage", () => {
  it("explains that onboarding requires the pending database migration", () => {
    expect(
      onboardingErrorMessage({ code: "PGRST202", message: "Could not find the function" }),
    ).toContain("migrations pendentes");
  });

  it("does not expose database internals for unknown failures", () => {
    expect(onboardingErrorMessage({ code: "XX000", message: "internal server detail" })).toBe(
      "Não foi possível configurar a loja. Confira os dados e tente novamente.",
    );
  });
});
