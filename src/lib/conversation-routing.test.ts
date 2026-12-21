import { describe, expect, it } from "vitest";
import { isHumanActive, isHumanRequest } from "./conversation-routing";

describe("roteamento de atendimento", () => {
  it("reconhece pedidos de atendimento humano", () => {
    expect(isHumanRequest("Quero falar com alguém")).toBe(true);
    expect(isHumanRequest("Preciso de um atendente")).toBe(true);
    expect(isHumanRequest("Quero um suco")).toBe(false);
  });
  it("mantém a pausa durante atendimento ou dentro do prazo", () => {
    const now = Date.parse("2026-12-19T12:00:00Z");
    expect(isHumanActive("human", null, now)).toBe(true);
    expect(isHumanActive("agent", "2026-12-19T13:00:00Z", now)).toBe(true);
    expect(isHumanActive("agent", "2026-12-19T11:00:00Z", now)).toBe(false);
  });
});
