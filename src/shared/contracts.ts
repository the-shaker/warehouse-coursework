import { z } from "zod";

export const skuSchema = z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{0,31}$/);
export const idSchema = z.uuid();
export const orderStatuses = ["NEW", "RESERVED", "PICKED", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
export const orderActions = ["RESERVE", "PICK", "CANCEL", "DISPATCH", "DELIVER"] as const;
export type OrderStatus = typeof orderStatuses[number];
export type OrderAction = typeof orderActions[number];

export const pageSchema = z.object({
  first: z.coerce.number().int().min(1).max(50).default(25),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});

export const lineSchema = z.object({ sku: skuSchema, quantity: z.number().int().min(1).max(1_000_000) });
export const linesSchema = z.array(lineSchema).min(1).max(10).refine(
  (lines) => new Set(lines.map(({ sku }) => sku)).size === lines.length,
  "Каждый SKU может присутствовать в заказе один раз",
);
export const productInput = z.object({ sku: skuSchema, name: z.string().trim().min(1).max(100) });
export const orderInput = z.object({ externalNumber: z.string().trim().min(1).max(64), lines: linesSchema });
export const receiptInput = lineSchema.extend({ operationId: idSchema });
export const stockCommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("RECEIVE"), lines: z.array(lineSchema).length(1) }),
  z.object({ type: z.literal("RESERVE"), orderId: idSchema, lines: linesSchema }),
  z.object({ type: z.literal("RELEASE"), orderId: idSchema }),
  z.object({ type: z.literal("CONSUME"), orderId: idSchema }),
]);

export type OrderLine = z.infer<typeof lineSchema>;
export type StockCommand = z.infer<typeof stockCommandSchema>;

export interface StockMovement {
  operationId: string;
  type: StockCommand["type"];
  orderId?: string;
  lines: OrderLine[];
  at: string;
}

export type StockFailure = {
  ok: false;
  code: "INSUFFICIENT_STOCK" | "NOT_FOUND" | "INVALID_TRANSITION" | "BAD_USER_INPUT";
  message: string;
  sku?: string;
};

export type StockResult = { ok: true; movement: StockMovement } | StockFailure;
