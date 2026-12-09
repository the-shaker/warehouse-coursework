import express from "express";
import { buildSchema, GraphQLError } from "graphql";
import { createHandler } from "graphql-http/lib/use/express";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  idSchema, orderInput, productInput, receiptInput, skuSchema, type OrderAction, type StockResult,
} from "../shared/contracts.js";
import { appError, baseApp, handleError, listen, upstream } from "../shared/http.js";

const inventory = process.env.INVENTORY_URL ?? "http://inventory:8081";
const fulfillment = process.env.FULFILLMENT_URL ?? "http://fulfillment:8082";
const schema = buildSchema(await readFile(new URL("./schema.graphql", import.meta.url), "utf8"));
const web = resolve(process.env.WEB_DIST ?? "web/dist");
type Context = { requestId?: string };
type Args = Record<string, unknown>;

function query(path: string, args: Args) {
  const search = new URLSearchParams();
  for (const [field, value] of Object.entries(args)) {
    if (value !== null && value !== undefined) search.append(field, String(value));
  }
  return search.size ? `${path}?${search}` : path;
}

function field(resolveValue: (args: Args, context: Context) => Promise<unknown>) {
  return async (args: Args, context: Context) => {
    try {
      return await resolveValue(args, context);
    } catch (error) {
      if (error instanceof GraphQLError) throw error;
      const failure = appError(error);
      if (failure.status >= 500) console.error(JSON.stringify({ requestId: context.requestId, code: failure.code, error: String(error) }));
      throw new GraphQLError(failure.message, { extensions: { code: failure.code, ...failure.details } });
    }
  };
}

const action = (kind: OrderAction) => field(({ orderId }, context) =>
  upstream(fulfillment, `/orders/${idSchema.parse(orderId)}/actions/${kind.toLowerCase()}`, {
    ...context, method: "POST", timeoutMs: 10_000,
  }));
const rootValue = {
  stock: field((args, context) => upstream(inventory, query("/stock", args), context)),
  stockMovements: field(({ sku, ...args }, context) =>
    upstream(inventory, query(`/stock/${skuSchema.parse(sku)}/movements`, args), context)),
  orders: field((args, context) => upstream(fulfillment, query("/orders", args), context)),
  order: field(({ id }, context) => upstream(fulfillment, `/orders/${idSchema.parse(id)}`, context)),
  createProduct: field(({ input }, context) =>
    upstream(inventory, "/products", { ...context, method: "POST", body: productInput.parse(input) })),
  receiveStock: field(async ({ input }, context) => {
    const { operationId, ...line } = receiptInput.parse(input);
    const result = await upstream<StockResult>(inventory, `/stock-operations/${operationId}`, {
      ...context, method: "PUT", body: { type: "RECEIVE", lines: [line] },
    });
    if (!result.ok) {
      const { code, message, sku } = result;
      throw new GraphQLError(message, { extensions: { code, sku } });
    }
    return result.movement;
  }),
  createOrder: field(({ input }, context) =>
    upstream(fulfillment, "/orders", { ...context, method: "POST", body: orderInput.parse(input) })),
  reserveOrder: action("RESERVE"),
  pickOrder: action("PICK"),
  cancelOrder: action("CANCEL"),
  dispatchOrder: action("DISPATCH"),
  deliverOrder: action("DELIVER"),
};

const app = baseApp();
app.all("/graphql", createHandler({
  schema,
  rootValue,
  context: ({ raw }) => ({ requestId: raw.res?.locals.requestId }),
}));
app.use(express.static(web));
app.get("/{*path}", (req, res) => {
  if (!req.accepts("html")) {
    res.sendStatus(404);
    return;
  }
  res.sendFile(resolve(web, "index.html"));
});
app.use(handleError);
listen(app, Number(process.env.PORT ?? 8080), "gateway");
