import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const endpoint = new URL("/graphql", process.env.WMS_URL ?? "http://127.0.0.1:8080");
const tag = randomUUID().slice(0, 8).toUpperCase();
const orderFields = "id status pendingAction { operationId } shipment { trackingNumber deliveredAt }";
export const sku = `CHECK-${tag}`;

export async function graph(query, variables) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(15_000),
  });
  assert.equal(response.status, 200);
  return response.json();
}

async function data(query, variables) {
  const result = await graph(query, variables);
  assert.equal(result.errors, undefined, JSON.stringify(result.errors));
  assert.ok(result.data);
  return result.data;
}

export async function addStock(item, quantity) {
  await data("mutation($input: ProductInput!) { createProduct(input: $input) { sku } }", {
    input: { sku: item, name: "Товар для проверки" },
  });
  if (quantity) {
    const operationId = randomUUID();
    const query = "mutation($input: ReceiptInput!) { receiveStock(input: $input) { operationId } }";
    const variables = { input: { operationId, sku: item, quantity } };
    assert.equal((await data(query, variables)).receiveStock.operationId, operationId);
    assert.equal((await data(query, variables)).receiveStock.operationId, operationId);
  }
}

export async function createOrder(name, lines = [{ sku, quantity: 1 }]) {
  const { createOrder } = await data(`mutation($input: OrderInput!) { createOrder(input: $input) { ${orderFields} } }`, {
    input: { externalNumber: `CHECK-${tag}-${name}`, lines },
  });
  assert.equal(createOrder.status, "NEW");
  return createOrder.id;
}

export function reserve(id) {
  return graph(`mutation($id: ID!) { reserveOrder(orderId: $id) { ${orderFields} } }`, { id });
}

export async function act(action, id) {
  const order = await data(`mutation($id: ID!) { ${action}(orderId: $id) { ${orderFields} } }`, { id });
  return order[action];
}

export async function stock(item = sku) {
  const result = await data("query($sku: String!) { stock(search: $sku) { sku onHand reserved available } }", { sku: item });
  return result.stock.find((product) => product.sku === item);
}

export async function movements(item = sku) {
  const result = await data("query($sku: String!) { stockMovements(sku: $sku) { type operationId } }", { sku: item });
  return result.stockMovements;
}

export async function competingOrders() {
  await addStock(sku, 1);
  const orders = await Promise.all([createOrder("A"), createOrder("B")]);
  const outcome = await Promise.all(orders.map(reserve));
  assert.equal(outcome.filter((row) => row.data?.reserveOrder.status === "RESERVED").length, 1);
  assert.equal(outcome.filter((row) => row.errors?.[0]?.extensions?.code === "INSUFFICIENT_STOCK").length, 1);
  const winner = outcome.findIndex((row) => row.data?.reserveOrder.status === "RESERVED");
  const loser = 1 - winner;
  assert.equal(outcome[loser].errors[0].extensions.sku, sku);
  const { order } = await data("query($id: ID!) { order(id: $id) { status pendingAction { operationId } } }", { id: orders[loser] });
  assert.deepEqual(order, { status: "NEW", pendingAction: null });
  assert.deepEqual(await stock(), { sku, onHand: 1, reserved: 1, available: 0 });
  const history = await movements();
  assert.equal(history.filter(({ type }) => type === "RECEIVE").length, 1);
  assert.equal(history.filter(({ type }) => type === "RESERVE").length, 1);
  return { winner: orders[winner], loser: orders[loser] };
}
