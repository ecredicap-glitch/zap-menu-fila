export function parseTableNumber(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{1,3}$/.test(value)) return null;
  return Number(value) >= 1 && Number(value) <= 999 ? value : null;
}

export function tableNumberFromOrder(order: unknown): string | null {
  return typeof order === "object" && order !== null && "table_number" in order
    ? parseTableNumber(order.table_number)
    : null;
}

export function validateOrderFulfillment(fulfillment: unknown, tableNumber: unknown) {
  if (fulfillment === "dine_in") {
    const table = parseTableNumber(tableNumber);
    if (!table) throw new Error("Informe uma mesa válida de 1 a 999.");
    return { fulfillment: "dine_in" as const, tableNumber: table };
  }
  if (fulfillment !== undefined && fulfillment !== "pickup" && fulfillment !== "delivery") {
    throw new Error("Tipo de pedido inválido.");
  }
  if (tableNumber !== undefined && tableNumber !== null) {
    throw new Error("Mesa só pode ser informada para consumo no local.");
  }
  return { fulfillment: fulfillment ?? "delivery", tableNumber: null } as {
    fulfillment: "pickup" | "delivery";
    tableNumber: null;
  };
}

export function buildTableLinks(baseUrl: string, storeSlug: string, totalTables: number) {
  const base = new URL(baseUrl.trim());
  if (
    (base.protocol !== "https:" && !(base.protocol === "http:" && base.hostname === "localhost")) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    base.pathname !== "/"
  ) {
    throw new Error("Informe somente o endereço público do site, começando com https://.");
  }
  if (
    !/^[a-z0-9-]{1,120}$/.test(storeSlug) ||
    !Number.isInteger(totalTables) ||
    totalTables < 1 ||
    totalTables > 100
  ) {
    throw new Error("Informe uma quantidade inteira de 1 a 100 mesas.");
  }
  return Array.from({ length: totalTables }, (_, index) => {
    const table = String(index + 1).padStart(2, "0");
    const url = new URL(`/loja/${storeSlug}`, base.origin);
    url.searchParams.set("mesa", table);
    return { table, url: url.toString() };
  });
}
