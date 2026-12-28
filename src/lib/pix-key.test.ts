import { describe, expect, it } from "vitest";
import { normalizePixKey } from "./pix-key";

describe("normalizePixKey", () => {
  it("valida e normaliza CPF", () => {
    expect(normalizePixKey("cpf", "529.982.247-25")).toEqual({
      ok: true,
      key: "52998224725",
    });
    expect(normalizePixKey("cpf", "111.111.111-11").ok).toBe(false);
    expect(normalizePixKey("cpf", "12345").ok).toBe(false);
  });

  it("valida e normaliza CNPJ", () => {
    expect(normalizePixKey("cnpj", "11.222.333/0001-81")).toEqual({
      ok: true,
      key: "11222333000181",
    });
    expect(normalizePixKey("cnpj", "11.111.111/1111-11").ok).toBe(false);
    expect(normalizePixKey("cnpj", "123").ok).toBe(false);
  });

  it("valida e normaliza telefone", () => {
    expect(normalizePixKey("phone", "(11) 98765-4321")).toEqual({
      ok: true,
      key: "+5511987654321",
    });
    expect(normalizePixKey("phone", "+55 11 3456-7890")).toEqual({
      ok: true,
      key: "+551134567890",
    });
    expect(normalizePixKey("phone", "12345").ok).toBe(false);
  });

  it("valida e normaliza e-mail", () => {
    expect(normalizePixKey("email", "  Loja@Exemplo.COM ")).toEqual({
      ok: true,
      key: "loja@exemplo.com",
    });
    expect(normalizePixKey("email", "invalido").ok).toBe(false);
  });

  it("valida chave aleatória UUID", () => {
    expect(
      normalizePixKey("random", "123E4567-E12B-12D1-A456-426655440000"),
    ).toEqual({
      ok: true,
      key: "123e4567-e12b-12d1-a456-426655440000",
    });
    expect(normalizePixKey("random", "curta").ok).toBe(false);
  });
});
