import express from "express";
import { z } from "zod";
import { idSchema, pageSchema, productInput, skuSchema, stockCommandSchema } from "../shared/contracts.js";
import { openDatabase } from "../shared/database.js";
import { baseApp, handleError, listen } from "../shared/http.js";
import { InventoryStore } from "./store.js";

const { client, db } = await openDatabase("inventory_db");
const store = new InventoryStore(client, db);
await store.init();

const app = baseApp(() => db.command({ ping: 1 }));
app.use(express.json({ limit: "64kb" }));
app.get("/stock", async (req, res) => {
  const query = pageSchema.extend({ search: z.string().trim().max(100).optional() }).parse(req.query);
  res.json(await store.stock(query));
});
app.get("/stock/:sku/movements", async (req, res) => {
  res.json(await store.movements(skuSchema.parse(req.params.sku), pageSchema.parse(req.query)));
});
app.post("/products", async (req, res) => {
  const { sku, name } = productInput.parse(req.body);
  res.status(201).json(await store.createProduct(sku, name));
});
app.put("/stock-operations/:operationId", async (req, res) => {
  const id = idSchema.parse(req.params.operationId);
  const command = stockCommandSchema.parse(req.body);
  const result = await store.apply(id, command);
  console.log(JSON.stringify({ requestId: res.locals.requestId, operationId: id, type: command.type, ok: result.ok }));
  res.json(result);
});
app.use(handleError);
listen(app, Number(process.env.PORT ?? 8081), "inventory", () => client.close());
