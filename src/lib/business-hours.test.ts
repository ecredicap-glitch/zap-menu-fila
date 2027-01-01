import { describe, expect, it } from "vitest";
import { isStoreOpen, parseOpeningHours } from "./business-hours";

const hours = { "1": { open: "18:00", close: "02:00" } };
const open = (iso: string) => isStoreOpen(hours, "America/Sao_Paulo", new Date(iso));

describe("horário de funcionamento", () => {
  it("considera sempre aberta a loja sem horários", () => {
    expect(isStoreOpen({}, "America/Sao_Paulo")).toBe(true);
  });

  it("abre e fecha no fuso da loja, inclusive virando a madrugada", () => {
    // 2027-01-04 é segunda-feira; Brasília está em UTC-3.
    expect(open("2027-01-04T20:59:00Z")).toBe(false);
    expect(open("2027-01-04T21:00:00Z")).toBe(true);
    expect(open("2027-01-05T04:59:00Z")).toBe(true);
    expect(open("2027-01-05T05:00:00Z")).toBe(false);
    expect(open("2027-01-05T21:00:00Z")).toBe(false);
  });

  it("descarta entradas malformadas", () => {
    expect(
      parseOpeningHours({ "1": { open: "25:00", close: "02:00" }, x: hours["1"], "2": null }),
    ).toEqual({});
    expect(parseOpeningHours(hours)).toEqual(hours);
  });
});
