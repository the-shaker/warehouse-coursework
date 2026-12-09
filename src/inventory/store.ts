import { createHash } from "node:crypto";
import { type ClientSession, type Db, type Filter, type MongoClient } from "mongodb";
import { type OrderLine, type StockCommand, type StockFailure, type StockMovement, type StockResult } from "../shared/contracts.js";
import { duplicateKey } from "../shared/database.js";
import { AppError } from "../shared/http.js";

interface Product { _id: string; name: string; onHand: number; reserved: number }
interface Reservation { _id: string; state: "HELD" | "RELEASED" | "CONSUMED"; lines: OrderLine[] }
interface Operation { _id: string; fingerprint: string; result: StockResult }
type Page = { first: number; offset: number };

const item = ({ _id, name, onHand, reserved }: Product) => ({
  sku: _id, name, onHand, reserved, available: onHand - reserved,
});

const issuanceFailure = (sku: string): StockFailure => ({
  ok: false, code: "INSUFFICIENT_STOCK", message: `Недостаточно товара для SKU ${sku}`, sku,
});

export class InventoryStore {
  private readonly products;
  private readonly reservations;
  private readonly operations;

  constructor(private readonly client: MongoClient, db: Db) {
    this.products = db.collection<Product>("products");
    this.reservations = db.collection<Reservation>("reservations");
    this.operations = db.collection<Operation>("stock_operations");
  }

  async init() {
    await this.operations.createIndex({ "result.movement.lines.sku": 1, "result.movement.at": -1 });
    await this.products.createIndex({ name: 1 });
  }

  async stock({ first, offset, search }: Page & { search?: string }) {
    const filter: Filter<Product> = {};
    if (search) {
      const literal = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const expression = new RegExp(literal, "i");
      filter.$or = [{ _id: expression }, { name: expression }];
    }
    return (await this.products.find(filter).sort({ _id: 1 }).skip(offset).limit(first).toArray()).map(item);
  }

  async movements(sku: string, { first, offset }: Page) {
    const records = await this.operations.find({ "result.movement.lines.sku": sku })
      .sort({ "result.movement.at": -1, _id: -1 }).skip(offset).limit(first).toArray();
    return records.flatMap(({ result }) => result.ok ? [result.movement] : []);
  }

  async createProduct(sku: string, name: string) {
    const product: Product = { _id: sku, name, onHand: 0, reserved: 0 };
    try {
      await this.products.insertOne(product);
    } catch (error) {
      if (duplicateKey(error)) throw new AppError(409, "CONFLICT", "Такой SKU уже существует", { sku });
      throw error;
    }
    return item(product);
  }

  async apply(operationId: string, command: StockCommand): Promise<StockResult> {
    const fingerprint = createHash("sha256").update(JSON.stringify(command)).digest("hex");
    try {
      return await this.client.withSession((session) => session.withTransaction(async () => {
        const previous = await this.operations.findOne({ _id: operationId }, { session });
        if (previous) return this.replay(previous, fingerprint);
        const result = await this.execute(session, operationId, command);
        await this.operations.insertOne({ _id: operationId, fingerprint, result }, { session });
        return result;
      }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } }));
    } catch (error) {
      if (!duplicateKey(error)) throw error;
      const previous = await this.operations.findOne({ _id: operationId });
      if (previous) return this.replay(previous, fingerprint);
      throw new AppError(409, "CONFLICT", "Резерв для заказа уже существует");
    }
  }

  private replay(previous: Operation, fingerprint: string) {
    if (previous.fingerprint !== fingerprint) {
      throw new AppError(409, "CONFLICT", "Идентификатор уже использован для другой команды");
    }
    return previous.result;
  }

  private async execute(session: ClientSession, operationId: string, command: StockCommand): Promise<StockResult> {
    const orderId = "orderId" in command ? command.orderId : undefined;
    let lines: OrderLine[];
    if (command.type === "RECEIVE" || command.type === "RESERVE") {
      lines = command.lines;
      if (command.type === "RESERVE" && await this.reservations.findOne({ _id: command.orderId }, { session })) {
        return { ok: false, code: "INVALID_TRANSITION", message: "Резерв для заказа уже создан" };
      }
    } else {
      const reservation = await this.reservations.findOne({ _id: command.orderId }, { session });
      if (!reservation || reservation.state !== "HELD") {
        return { ok: false, code: "INVALID_TRANSITION", message: "У заказа нет действующего резерва" };
      }
      lines = reservation.lines;
    }

    const products = await this.products.find({ _id: { $in: lines.map(({ sku }) => sku) } }, { session }).toArray();
    const bySku = new Map(products.map((product) => [product._id, product]));
    for (const { sku, quantity } of lines) {
      const product = bySku.get(sku);
      if (!product) return { ok: false, code: "NOT_FOUND", message: `Товар ${sku} не найден`, sku };
      if (command.type === "RESERVE" && product.onHand - product.reserved < quantity) return issuanceFailure(sku);
      if (command.type === "RECEIVE" && product.onHand + quantity > 2_147_483_647) {
        return { ok: false, code: "BAD_USER_INPUT", message: "Превышен допустимый остаток", sku };
      }
    }

    const changes = {
      RECEIVE: (quantity: number) => ({ onHand: quantity }),
      RESERVE: (quantity: number) => ({ reserved: quantity }),
      RELEASE: (quantity: number) => ({ reserved: -quantity }),
      CONSUME: (quantity: number) => ({ onHand: -quantity, reserved: -quantity }),
    };
    for (const { sku, quantity } of lines) {
      await this.products.updateOne({ _id: sku }, { $inc: changes[command.type](quantity) }, { session });
    }
    if (command.type === "RESERVE") {
      await this.reservations.insertOne({ _id: command.orderId, state: "HELD", lines }, { session });
    } else if (command.type === "RELEASE" || command.type === "CONSUME") {
      await this.reservations.updateOne(
        { _id: command.orderId },
        { $set: { state: command.type === "RELEASE" ? "RELEASED" : "CONSUMED" } },
        { session },
      );
    }
    const movement: StockMovement = { operationId, orderId, type: command.type, lines, at: new Date().toISOString() };
    return { ok: true, movement };
  }
}
