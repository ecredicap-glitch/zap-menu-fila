import { describe, expect, it } from "vitest";
import { buildTableLinks, parseTableNumber, validateOrderFulfillment } from "./table-orders";

describe("pedidos por mesa", () => {
  it("preserva a mesa 04 do link e aceita somente números de 1 a 999", () => {
    expect(parseTableNumber("04")).toBe("04");
    for (const value of ["0", "000", "1000", "-1", "4a", " 4", 4, null])
      expect(parseTableNumber(value)).toBeNull();
    expect(parseTableNumber("999")).toBe("999");
  });
  it("exige mesa para consumo local e rejeita mesa em entrega ou retirada", () => {
    expect(validateOrderFulfillment("dine_in", "04")).toEqual({
      fulfillment: "dine_in",
      tableNumber: "04",
    });
    expect(() => validateOrderFulfillment("dine_in", undefined)).toThrow();
    expect(() => validateOrderFulfillment("delivery", "04")).toThrow();
    expect(() => validateOrderFulfillment("pickup", "04")).toThrow();
    expect(() => validateOrderFulfillment("invalid", undefined)).toThrow();
    expect(validateOrderFulfillment("delivery", undefined).fulfillment).toBe("delivery");
  });
  it("gera os links da própria loja sem serviços externos e limita a impressão", () => {
    const links = buildTableLinks("https://restaurante.example", "minha-loja", 4);
    expect(links).toHaveLength(4);
    expect(links[3]).toEqual({
      table: "04",
      url: "https://restaurante.example/loja/minha-loja?mesa=04",
    });
    for (const count of [0, 101, 1.5, NaN])
      expect(() => buildTableLinks("https://restaurante.example", "loja", count)).toThrow();
    expect(() => buildTableLinks("https://user:pass@restaurante.example", "loja", 1)).toThrow();
    expect(() => buildTableLinks("javascript:alert(1)", "loja", 1)).toThrow();
  });
});
