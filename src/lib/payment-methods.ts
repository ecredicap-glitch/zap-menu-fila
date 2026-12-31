export const paymentMethods = [
  "cash",
  "card_on_delivery",
  "pix_on_delivery",
  "pix_prepaid",
] as const;
export type PaymentMethod = (typeof paymentMethods)[number];
export const paymentLabels: Record<PaymentMethod, string> = {
  cash: "Dinheiro",
  card_on_delivery: "Cartão na entrega/retirada",
  pix_on_delivery: "Pix na entrega/retirada",
  pix_prepaid: "Pix agora",
};
export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return typeof value === "string" && (paymentMethods as readonly string[]).includes(value);
}
export function paymentLabelFor(method: string | null | undefined): string {
  return isPaymentMethod(method) ? paymentLabels[method] : "Pagamento não informado";
}
export function parseReaisToCents(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole = "0", fraction = ""] = normalized.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
