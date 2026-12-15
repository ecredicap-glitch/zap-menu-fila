export type OrderStatus =
  | "recebido"
  | "em_preparo"
  | "pronto"
  | "saiu_entrega"
  | "entregue"
  | "cancelado";

export interface QueueOrderInput {
  id: string;
  status: OrderStatus;
  prepMinutes: number;
  createdAt: string;
}

export interface QueueEstimate {
  activeOrdersCount: number;
  positionInQueue: number;
  estimatedWaitMinutes: number;
  kitchenLoad: "baixa" | "media" | "alta";
}

const ACTIVE_QUEUE_STATUSES: ReadonlySet<OrderStatus> = new Set([
  "recebido",
  "em_preparo",
]);

/**
 * Calcula a posição na fila e o tempo estimado de espera (em minutos)
 * considerando pedidos ativos, capacidade paralela da cozinha e tempo de preparo.
 */
export function calculateQueueEstimate(
  orders: QueueOrderInput[],
  newOrderPrepMinutes = 20,
  kitchenParallelCapacity = 2
): QueueEstimate {
  const safeCapacity = Math.max(1, kitchenParallelCapacity);
  const activeOrders = orders.filter((o) => ACTIVE_QUEUE_STATUSES.has(o.status));
  const activeCount = activeOrders.length;

  const totalPendingPrep = activeOrders.reduce(
    (sum, order) => sum + Math.max(5, order.prepMinutes),
    0
  );

  // Tempo médio até liberar um slot + tempo de preparo do novo pedido
  const queueDelay = Math.ceil(totalPendingPrep / safeCapacity);
  const estimatedWaitMinutes = queueDelay + Math.max(5, newOrderPrepMinutes);

  let kitchenLoad: QueueEstimate["kitchenLoad"] = "baixa";
  if (activeCount >= 6) {
    kitchenLoad = "alta";
  } else if (activeCount >= 3) {
    kitchenLoad = "media";
  }

  return {
    activeOrdersCount: activeCount,
    positionInQueue: activeCount + 1,
    estimatedWaitMinutes,
    kitchenLoad,
  };
}

export function getNextOrderStatus(current: OrderStatus): OrderStatus | null {
  switch (current) {
    case "recebido":
      return "em_preparo";
    case "em_preparo":
      return "pronto";
    case "pronto":
      return "saiu_entrega";
    case "saiu_entrega":
      return "entregue";
    default:
      return null;
  }
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  recebido: "Recebido",
  em_preparo: "Em preparo",
  pronto: "Pronto",
  saiu_entrega: "Saiu para entrega",
  entregue: "Entregue",
  cancelado: "Cancelado",
};
