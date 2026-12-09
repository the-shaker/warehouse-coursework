import { setTimeout } from "node:timers/promises";
import { competingOrders, graph, sku } from "./scenario.mjs";

let ready = false;
for (let attempt = 0; attempt < 20; attempt += 1) {
  try {
    const result = await graph("{ stock(first: 1) { sku } orders(first: 1) { id } }");
    if (result.data && !result.errors) {
      ready = true;
      break;
    }
  } catch {
    // Kubernetes can report a completed rollout just before the NodePort routes requests.
  }
  await setTimeout(1000);
}
if (!ready) throw new Error("GraphQL did not become ready after the rollout");
await competingOrders();
console.log(`${sku}: one RESERVED, one INSUFFICIENT_STOCK, onHand=1 reserved=1 available=0`);
