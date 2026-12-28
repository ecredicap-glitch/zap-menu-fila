import { describe, expect, it, vi } from "vitest";
import { parseOrderBody, verifyTurnstileToken } from "./order-security";

describe("parseOrderBody", () => {
  it("recusa corpo acima de 32000 caracteres com 413", () => {
    const res = parseOrderBody("a".repeat(32_001));
    expect(res).toEqual({ ok: false, status: 413, error: "Pedido muito grande." });
  });

  it("recusa JSON inválido com 400", () => {
    const res = parseOrderBody("{invalido");
    expect(res).toEqual({ ok: false, status: 400, error: "Pedido inválido." });
  });

  it("aceita JSON válido dentro do limite", () => {
    expect(parseOrderBody('{"slug":"loja"}')).toEqual({
      ok: true,
      data: { slug: "loja" },
    });
  });
});

describe("verifyTurnstileToken", () => {
  it("permite continuar e registra aviso quando TURNSTILE_SECRET_KEY não existe", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await verifyTurnstileToken(undefined, null, undefined);
    expect(res).toEqual({ ok: true });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("recusa com 403 quando token falta ou siteverify falha", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: false }),
    }) as unknown as typeof fetch;
    const missing = await verifyTurnstileToken(undefined, "1.2.3.4", "sec");
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.status).toBe(403);

    const failed = await verifyTurnstileToken("tok", "1.2.3.4", "sec", mockFetch);
    expect(failed.ok).toBe(false);
    if (!failed.ok) expect(failed.status).toBe(403);
  });

  it("aceita quando siteverify retorna success: true", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    }) as unknown as typeof fetch;
    const res = await verifyTurnstileToken("tok", "1.2.3.4", "sec", mockFetch);
    expect(res).toEqual({ ok: true });
  });
});
