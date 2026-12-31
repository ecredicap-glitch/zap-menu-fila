import { describe, expect, it } from "vitest";
import { paymentLabelFor } from "./payment-methods";

describe("paymentLabelFor", () => {
  it("retorna o rótulo para métodos válidos", () => {
    expect(paymentLabelFor("cash")).toBe("Dinheiro");
    expect(paymentLabelFor("card_on_delivery")).toBe("Cartão na entrega/retirada");
    expect(paymentLabelFor("pix_on_delivery")).toBe("Pix na entrega/retirada");
    expect(paymentLabelFor("pix_prepaid")).toBe("Pix agora");
  });

  it("retorna 'Pagamento não informado' para nulo, vazio ou desconhecido", () => {
    expect(paymentLabelFor(null)).toBe("Pagamento não informado");
    expect(paymentLabelFor(undefined)).toBe("Pagamento não informado");
    expect(paymentLabelFor("")).toBe("Pagamento não informado");
    expect(paymentLabelFor("na_entrega")).toBe("Pagamento não informado");
    expect(paymentLabelFor("not_informed")).toBe("Pagamento não informado");
  });
});
