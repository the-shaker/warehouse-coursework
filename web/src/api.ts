export type OrderStatus = "NEW" | "RESERVED" | "PICKED" | "SHIPPED" | "DELIVERED" | "CANCELLED";
export type OrderAction = "RESERVE" | "PICK" | "CANCEL" | "DISPATCH" | "DELIVER";
export type Item = { sku: string; name: string; onHand: number; reserved: number; available: number };
export type Line = { sku: string; quantity: number };
export type Movement = { operationId: string; type: string; lines: Line[]; at: string };
export type Shipment = { trackingNumber: string; carrier: string; dispatchedAt: string; deliveredAt: string | null };
export type Order = {
  id: string;
  externalNumber: string;
  status: OrderStatus;
  lines: Line[];
  pendingAction: { action: OrderAction; operationId: string } | null;
  shipment: Shipment | null;
  updatedAt: string;
};

export const statusLabel: Record<OrderStatus, string> = {
  NEW: "Новый", RESERVED: "Зарезервирован", PICKED: "Собран",
  SHIPPED: "Отгружен", DELIVERED: "Доставлен", CANCELLED: "Отменён",
};
export const actionLabel: Record<OrderAction, string> = {
  RESERVE: "Зарезервировать", PICK: "Подтвердить комплектацию", CANCEL: "Отменить заказ",
  DISPATCH: "Оформить отгрузку", DELIVER: "Подтвердить доставку",
};
const mutation: Record<OrderAction, string> = {
  RESERVE: "reserveOrder", PICK: "pickOrder", CANCEL: "cancelOrder", DISPATCH: "dispatchOrder", DELIVER: "deliverOrder",
};
const stockFields = "sku name onHand reserved available";
const orderFields = `
  id externalNumber status updatedAt
  lines { sku quantity }
  pendingAction { action operationId }
  shipment { trackingNumber carrier dispatchedAt deliveredAt }
`;

export function time(value: string) {
  return new Intl.DateTimeFormat("ru-RU", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Операция завершилась ошибкой";
}

async function graph<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/graphql", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, variables }),
    });
  } catch {
    throw new Error("Связь со стендом потеряна. Повторите запрос.");
  }
  if (!response.headers.get("content-type")?.includes("json")) throw new Error("Стенд временно недоступен");
  const body: { data?: T; errors?: { message: string }[] } = await response.json();
  if (body.errors?.length) throw new Error(body.errors[0].message);
  if (!response.ok || !body.data) throw new Error("Сервис не подтвердил операцию");
  return body.data;
}

export const api = {
  async stock(search: string, offset: number) {
    const data = await graph<{ stock: Item[] }>(
      `query($search: String, $offset: Int!) { stock(search: $search, offset: $offset) { ${stockFields} } }`,
      { search, offset },
    );
    return data.stock;
  },
  async movements(sku: string) {
    const data = await graph<{ stockMovements: Movement[] }>(`
      query($sku: String!) { stockMovements(sku: $sku) { operationId type at lines { sku quantity } } }`, { sku });
    return data.stockMovements;
  },
  async addProduct(sku: string, name: string) {
    return graph(`mutation($input: ProductInput!) { createProduct(input: $input) { sku } }`, { input: { sku, name } });
  },
  async receive(operationId: string, sku: string, quantity: number) {
    return graph(`mutation($input: ReceiptInput!) { receiveStock(input: $input) { operationId } }`, {
      input: { operationId, sku, quantity },
    });
  },
  async orders(statuses: OrderStatus[] | undefined, offset: number) {
    const data = await graph<{ orders: Order[] }>(
      `query($statuses: [OrderStatus!], $offset: Int!) { orders(statuses: $statuses, offset: $offset) { ${orderFields} } }`,
      { statuses, offset },
    );
    return data.orders;
  },
  async order(id: string) {
    const data = await graph<{ order: Order }>(`query($id: ID!) { order(id: $id) { ${orderFields} } }`, { id });
    return data.order;
  },
  async addOrder(externalNumber: string, lines: Line[]) {
    const data = await graph<{ createOrder: Order }>(`
      mutation($input: OrderInput!) { createOrder(input: $input) { ${orderFields} } }`, { input: { externalNumber, lines } });
    return data.createOrder;
  },
  async act(orderId: string, action: OrderAction) {
    const operation = mutation[action];
    const data = await graph<Record<string, Order>>( `
      mutation($orderId: ID!) { ${operation}(orderId: $orderId) { ${orderFields} } }`, { orderId });
    return data[operation];
  },
};
