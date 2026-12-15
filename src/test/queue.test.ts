import { describe, expect, it } from "vitest";
import {
  calculateQueueEstimate,
  getNextOrderStatus,
  QueueOrderInput,
} from "../lib/queue";

describe("calculateQueueEstimate", () => {
  it("returns base prep time when queue is empty", () => {
    const result = calculateQueueEstimate([], 20, 2);
    expect(result.activeOrdersCount).toBe(0);
    expect(result.positionInQueue).toBe(1);
    expect(result.estimatedWaitMinutes).toBe(20);
    expect(result.kitchenLoad).toBe("baixa");
  });

  it("ignores completed or ready orders when calculating active queue", () => {
    const orders: QueueOrderInput[] = [
      { id: "1", status: "entregue", prepMinutes: 25, createdAt: "2026-01-01" },
      { id: "2", status: "pronto", prepMinutes: 20, createdAt: "2026-01-01" },
      { id: "3", status: "em_preparo", prepMinutes: 20, createdAt: "2026-01-01" },
    ];
    const result = calculateQueueEstimate(orders, 15, 2);
    expect(result.activeOrdersCount).toBe(1);
    expect(result.positionInQueue).toBe(2);
    expect(result.estimatedWaitMinutes).toBe(25);
    expect(result.kitchenLoad).toBe("baixa");
  });

  it("reports media and alta kitchen load as active orders grow", () => {
    const makeOrders = (count: number): QueueOrderInput[] =>
      Array.from({ length: count }, (_, idx) => ({
        id: String(idx),
        status: "recebido",
        prepMinutes: 15,
        createdAt: "2026-01-01",
      }));

    expect(calculateQueueEstimate(makeOrders(3), 15, 2).kitchenLoad).toBe("media");
    expect(calculateQueueEstimate(makeOrders(6), 15, 2).kitchenLoad).toBe("alta");
  });
});

describe("getNextOrderStatus", () => {
  it("advances statuses in order and returns null at entregue", () => {
    expect(getNextOrderStatus("recebido")).toBe("em_preparo");
    expect(getNextOrderStatus("em_preparo")).toBe("pronto");
    expect(getNextOrderStatus("pronto")).toBe("saiu_entrega");
    expect(getNextOrderStatus("saiu_entrega")).toBe("entregue");
    expect(getNextOrderStatus("entregue")).toBeNull();
  });
});
