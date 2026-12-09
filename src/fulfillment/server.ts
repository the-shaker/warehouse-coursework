import express from "express";
import { z } from "zod";
import { idSchema, orderActions, orderInput, orderStatuses, pageSchema } from "../shared/contracts.js";
import { openDatabase } from "../shared/database.js";
import { baseApp, handleError, listen } from "../shared/http.js";
import { Orders } from "./orders.js";

const { client, db } = await openDatabase("fulfillment_db");
const orders = new Orders(db, process.env.INVENTORY_URL ?? "http://inventory:8081");
await orders.init();

const app = baseApp(() => db.command({ ping: 1 }));
app.use(express.json({ limit: "64kb" }));
app.get("/orders", async (req, res) => {
  const { statuses, ...page } = pageSchema.extend({ statuses: z.string().optional() }).parse(req.query);
  const statusList = statuses ? z.array(z.enum(orderStatuses)).parse(statuses.split(",")) : undefined;
  res.json(await orders.list({ ...page, statuses: statusList }));
});
app.get("/orders/:id", async (req, res) => {
  res.json(await orders.get(idSchema.parse(req.params.id)));
});
app.post("/orders", async (req, res) => {
  const { externalNumber, lines } = orderInput.parse(req.body);
  res.status(201).json(await orders.create(externalNumber, lines));
});
app.post("/orders/:id/actions/:action", async (req, res) => {
  const action = z.enum(orderActions).parse(String(req.params.action).toUpperCase());
  res.json(await orders.act(idSchema.parse(req.params.id), action, res.locals.requestId));
});
app.use(handleError);
listen(app, Number(process.env.PORT ?? 8082), "fulfillment", () => client.close());
