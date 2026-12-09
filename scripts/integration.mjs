import assert from "node:assert/strict";
import { act, addStock, competingOrders, createOrder, movements, reserve, sku, stock } from "./scenario.mjs";

const { winner, loser } = await competingOrders();
console.log("Конкуренция и повтор приёмки: пройдено");

assert.equal((await act("cancelOrder", winner)).status, "CANCELLED");
assert.deepEqual(await stock(), { sku, onHand: 1, reserved: 0, available: 1 });
assert.equal((await act("reserveOrder", loser)).status, "RESERVED");
assert.equal((await act("pickOrder", loser)).status, "PICKED");
const shipped = await act("dispatchOrder", loser);
assert.equal(shipped.status, "SHIPPED");
assert.ok(shipped.shipment.trackingNumber);
assert.equal((await act("dispatchOrder", loser)).shipment.trackingNumber, shipped.shipment.trackingNumber);
assert.deepEqual(await stock(), { sku, onHand: 0, reserved: 0, available: 0 });
assert.equal((await movements()).filter(({ type }) => type === "CONSUME").length, 1);
const delivered = await act("deliverOrder", loser);
assert.equal(delivered.status, "DELIVERED");
assert.ok(delivered.shipment.deliveredAt);
console.log("Отмена, повтор резерва, комплектация, повтор отгрузки и доставка: пройдено");

const available = `${sku}-YES`;
const unavailable = `${sku}-NO`;
await addStock(available, 2);
await addStock(unavailable, 0);
const multi = await createOrder("MULTI", [{ sku: available, quantity: 1 }, { sku: unavailable, quantity: 1 }]);
const failed = await reserve(multi);
assert.equal(failed.errors?.[0]?.extensions?.code, "INSUFFICIENT_STOCK");
assert.equal(failed.errors[0].extensions.sku, unavailable);
assert.deepEqual(await stock(available), { sku: available, onHand: 2, reserved: 0, available: 2 });
assert.equal((await movements(available)).filter(({ type }) => type === "RESERVE").length, 0);
console.log("Дефицит одной строки без частичного резерва: пройдено");
