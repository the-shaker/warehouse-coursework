import { randomUUID } from "node:crypto";
import { type Db, type Filter } from "mongodb";
import { type OrderAction, type OrderLine, type OrderStatus, type StockCommand, type StockResult } from "../shared/contracts.js";
import { duplicateKey } from "../shared/database.js";
import { AppError, upstream } from "../shared/http.js";

type PendingAction = { action: OrderAction; operationId: string };
type Shipment = { trackingNumber: string; carrier: string; dispatchedAt: string; deliveredAt: string | null };
type Transition = {
  action: OrderAction;
  from: OrderStatus;
  to: OrderStatus;
  operationId?: string;
  errorCode?: string;
  at: string;
};

interface Order {
  _id: string;
  externalNumber: string;
  status: OrderStatus;
  lines: OrderLine[];
  pendingAction: PendingAction | null;
  shipment: Shipment | null;
  history: Transition[];
  createdAt: string;
  updatedAt: string;
}

const transitions: Record<OrderStatus, Partial<Record<OrderAction, OrderStatus>>> = {
  NEW: { RESERVE: "RESERVED", CANCEL: "CANCELLED" },
  RESERVED: { PICK: "PICKED", CANCEL: "CANCELLED" },
  PICKED: { DISPATCH: "SHIPPED", CANCEL: "CANCELLED" },
  SHIPPED: { DELIVER: "DELIVERED" },
  DELIVERED: {},
  CANCELLED: {},
};

const view = ({ _id, ...order }: Order) => ({ id: _id, ...order });
const inProgress = () => new AppError(409, "OPERATION_IN_PROGRESS", "Дождитесь завершения текущего действия");

export class Orders {
  private readonly collection;

  constructor(db: Db, private readonly inventoryUrl: string) {
    this.collection = db.collection<Order>("orders");
  }

  async init() {
    await this.collection.createIndex({ externalNumber: 1 }, { unique: true });
    await this.collection.createIndex({ status: 1, updatedAt: -1 });
  }

  async list(query: { first: number; offset: number; statuses?: OrderStatus[] }) {
    const filter: Filter<Order> = query.statuses?.length ? { status: { $in: query.statuses } } : {};
    const orders = await this.collection.find(filter).sort({ updatedAt: -1, _id: 1 })
      .skip(query.offset).limit(query.first).toArray();
    return orders.map(view);
  }

  async get(id: string) {
    return view(await this.load(id));
  }

  async create(externalNumber: string, lines: OrderLine[]) {
    const now = new Date().toISOString();
    const order: Order = {
      _id: randomUUID(), externalNumber, lines, status: "NEW", pendingAction: null, shipment: null,
      history: [], createdAt: now, updatedAt: now,
    };
    try {
      await this.collection.insertOne(order);
    } catch (error) {
      if (duplicateKey(error)) throw new AppError(409, "CONFLICT", "Заказ с таким внешним номером уже существует");
      throw error;
    }
    return view(order);
  }

  async act(id: string, action: OrderAction, requestId: string) {
    const order = await this.load(id);
    if (order.pendingAction) {
      if (order.pendingAction.action !== action) throw inProgress();
      return this.finishStockAction(order, order.pendingAction, requestId);
    }
    if (order.history.some((entry) => entry.action === action && !entry.errorCode)) return view(order);

    const next = transitions[order.status][action];
    if (!next) throw new AppError(409, "INVALID_TRANSITION", "Действие недоступно для текущего статуса заказа");

    const command = this.stockCommand(order, action);
    if (!command) return this.completeLocal(order, action, next);

    const pending = { action, operationId: randomUUID() };
    const updated = await this.collection.findOneAndUpdate(
      { _id: id, status: order.status, pendingAction: null },
      { $set: { pendingAction: pending, updatedAt: new Date().toISOString() } },
      { returnDocument: "after" },
    );
    if (updated) return this.finishStockAction(updated, pending, requestId);
    const current = await this.load(id);
    if (current.pendingAction?.action === action) {
      return this.finishStockAction(current, current.pendingAction, requestId);
    }
    if (current.history.some((entry) => entry.action === action && !entry.errorCode)) return view(current);
    throw inProgress();
  }

  private async load(id: string) {
    const order = await this.collection.findOne({ _id: id });
    if (!order) throw new AppError(404, "NOT_FOUND", "Заказ не найден");
    return order;
  }

  private stockCommand(order: Order, action: OrderAction): StockCommand | undefined {
    if (action === "RESERVE") return { type: "RESERVE", orderId: order._id, lines: order.lines };
    if (action === "DISPATCH") return { type: "CONSUME", orderId: order._id };
    if (action === "CANCEL" && order.status !== "NEW") return { type: "RELEASE", orderId: order._id };
  }

  private async finishStockAction(order: Order, pending: PendingAction, requestId: string) {
    const { action, operationId } = pending;
    const body = this.stockCommand(order, action);
    const target = transitions[order.status][action];
    if (!body || !target) throw new AppError(500, "INTERNAL_ERROR", "Ожидающее действие несовместимо со статусом");
    const result = await upstream<StockResult>(this.inventoryUrl, `/stock-operations/${operationId}`, {
      method: "PUT", body, requestId,
    });

    const now = new Date().toISOString();
    const to = result.ok ? target : order.status;
    const history: Transition = { action, from: order.status, to, operationId, at: now };
    if (!result.ok) history.errorCode = result.code;
    const shipment = result.ok && action === "DISPATCH"
      ? { trackingNumber: `DEMO-${order._id}`, carrier: "Демо-доставка", dispatchedAt: now, deliveredAt: null }
      : order.shipment;
    const updated = await this.collection.findOneAndUpdate(
      { _id: order._id, status: order.status, "pendingAction.operationId": operationId },
      { $set: { status: to, pendingAction: null, shipment, updatedAt: now }, $push: { history } },
      { returnDocument: "after" },
    );
    console.log(JSON.stringify({ requestId, operationId, orderId: order._id, action, status: to, ok: result.ok }));
    if (!result.ok) {
      const { code, message, sku } = result;
      throw new AppError(code === "NOT_FOUND" ? 404 : 409, code, message, sku ? { sku } : {});
    }
    return view(updated ?? await this.load(order._id));
  }

  private async completeLocal(order: Order, action: OrderAction, to: OrderStatus) {
    const now = new Date().toISOString();
    const shipment = action === "DELIVER" && order.shipment ? { ...order.shipment, deliveredAt: now } : order.shipment;
    const updated = await this.collection.findOneAndUpdate(
      { _id: order._id, status: order.status, pendingAction: null },
      {
        $set: { status: to, shipment, updatedAt: now },
        $push: { history: { action, from: order.status, to, at: now } },
      },
      { returnDocument: "after" },
    );
    if (updated) return view(updated);
    const current = await this.load(order._id);
    if (current.history.some((entry) => entry.action === action && !entry.errorCode)) return view(current);
    throw inProgress();
  }
}
