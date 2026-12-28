import { describe, expect, it } from "vitest";
import { buildPixPayload, crc16Ccitt } from "./pix";

describe("Pix estático", () => {
  it("calcula CRC16-CCITT", () => expect(crc16Ccitt("123456789")).toBe("29B1"));
  it("reproduz o exemplo estático do Banco Central", () => {
    const prefix =
      "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304";
    expect(crc16Ccitt(prefix)).toBe("1D3D");
  });
  it("inclui valor, referência e checksum", () => {
    const value = buildPixPayload({
      key: "123e4567-e12b-12d1-a456-426655440000",
      receiverName: "Pão da Vila",
      receiverCity: "São Paulo",
      amountCents: 2590,
      txid: "FP-ABC123",
    });
    expect(value).toContain("540525.90");
    expect(value).toContain("5911PAO DA VILA");
    expect(value).toContain("0508FPABC123");
    expect(value.slice(-4)).toBe(crc16Ccitt(value.slice(0, -4)));
  });
  it("recusa valor inválido", () => {
    expect(() =>
      buildPixPayload({
        key: "abc",
        receiverName: "Loja",
        receiverCity: "Recife",
        amountCents: 0,
        txid: "123",
      }),
    ).toThrow();
  });
});
