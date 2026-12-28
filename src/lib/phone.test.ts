import { describe, expect, it } from "vitest";
import { samePhone } from "./phone";

describe("samePhone", () => {
  it("compara números iguais com formatações diferentes", () => {
    expect(samePhone("+55 (11) 98765-4321", "5511987654321")).toBe(true);
  });

  it("considera iguais números brasileiros com e sem o nono dígito", () => {
    expect(samePhone("+5511987654321", "+551187654321")).toBe(true);
    expect(samePhone("551187654321", "5511987654321")).toBe(true);
  });

  it("rejeita números diferentes ou vazios", () => {
    expect(samePhone("+5511987654321", "+5511912345678")).toBe(false);
    expect(samePhone("", "")).toBe(false);
    expect(samePhone(null, "+5511987654321")).toBe(false);
  });
});
