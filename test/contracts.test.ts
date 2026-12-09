import { describe, expect, it } from "vitest";
import { orderInput, receiptInput, stockCommandSchema } from "../src/shared/contracts.js";

describe("Складские команды", () => {
  it("проверяет повтор SKU после нормализации", () => {
    const result = orderInput.safeParse({
      externalNumber: "DEMO-ORDER",
      lines: [{ sku: "demo-01", quantity: 1 }, { sku: " DEMO-01 ", quantity: 1 }],
    });
    expect(result.success).toBe(false);
  });

  it("требует положительное целое количество и идентификатор операции", () => {
    for (const quantity of [0, -1, 1.5]) {
      expect(receiptInput.safeParse({ sku: "DEMO-01", quantity, operationId: crypto.randomUUID() }).success).toBe(false);
    }
    expect(receiptInput.safeParse({ sku: "DEMO-01", quantity: 1 }).success).toBe(false);
  });

  it("различает создание резерва и использование существующего резерва", () => {
    const orderId = crypto.randomUUID();
    expect(stockCommandSchema.safeParse({ type: "RESERVE", orderId }).success).toBe(false);
    expect(stockCommandSchema.safeParse({ type: "CONSUME", orderId }).success).toBe(true);
  });
});
