import express, { type ErrorRequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export function appError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) {
    return new AppError(400, "BAD_USER_INPUT", error.issues[0]?.message ?? "Проверьте поля запроса");
  }
  if (error instanceof SyntaxError && "status" in error && error.status === 400) {
    return new AppError(400, "BAD_USER_INPUT", "Ожидается корректный JSON");
  }
  return new AppError(500, "INTERNAL_ERROR", "Операция завершилась ошибкой");
}

export function baseApp(ready: () => Promise<unknown> = async () => {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    const requestId = req.get("x-request-id") ?? randomUUID();
    res.locals.requestId = requestId;
    res.set("x-request-id", requestId);
    next();
  });
  app.get("/healthz", (_req, res) => { res.json({ ok: true }); });
  app.get("/readyz", async (_req, res) => {
    try {
      await ready();
      res.json({ ok: true });
    } catch {
      res.status(503).json({ ok: false });
    }
  });
  return app;
}

export const handleError: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const failure = appError(error);
  if (failure.status >= 500) {
    console.error(JSON.stringify({
      requestId: res.locals.requestId,
      method: req.method,
      path: req.path,
      code: failure.code,
      error: String(error),
    }));
  }
  res.status(failure.status).json({
    error: { code: failure.code, message: failure.message, ...failure.details },
  });
};

type UpstreamOptions = { method?: string; body?: unknown; requestId?: string; timeoutMs?: number };

export async function upstream<T>(base: string, path: string, options: UpstreamOptions = {}): Promise<T> {
  let response: Response;
  let payload: unknown;
  try {
    const headers = new Headers();
    if (options.body !== undefined) headers.set("content-type", "application/json");
    if (options.requestId) headers.set("x-request-id", options.requestId);
    response = await fetch(new URL(path, base), {
      method: options.method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(options.timeoutMs ?? 7_000),
    });
    payload = await response.json();
  } catch {
    throw new AppError(503, "UPSTREAM_UNAVAILABLE", "Сервис недоступен. Повторите операцию");
  }

  if (response.ok) return payload as T;
  if (response.status < 500 && payload && typeof payload === "object" && "error" in payload) {
    const { code, message, ...details } = payload.error as { code: string; message: string } & Record<string, unknown>;
    throw new AppError(response.status, code, message, details);
  }
  throw new AppError(503, "UPSTREAM_UNAVAILABLE", "Сервис не подтвердил операцию. Повторите запрос");
}

export function listen(app: ReturnType<typeof baseApp>, port: number, service: string, close?: () => Promise<void>) {
  const server = app.listen(port, "0.0.0.0", () => console.log(JSON.stringify({ service, listening: port })));
  const stop = () => {
    server.close(async () => { await close?.(); });
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}
