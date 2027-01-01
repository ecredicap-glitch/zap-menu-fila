/** Códigos levantados pela regra de pedidos no banco (migration 0023). */
const messages: Record<string, string> = {
  FP001: "A loja está fechada para pedidos no momento.",
  FP002: "Escolha um bairro atendido pela loja.",
  FP003: "O valor para troco deve ser igual ou maior que o total com a entrega.",
};

export function orderRuleMessage(code: string | undefined): string | null {
  return (code && messages[code]) || null;
}
