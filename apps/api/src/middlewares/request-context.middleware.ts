import { createMiddleware } from "hono/factory";
import type { Env, Variables } from "../types";
import { emitOperationalEvent } from "../integrations/observability";

export const requestContextMiddleware = createMiddleware<{
  Bindings: Env;
  Variables: Variables;
}>(async (context, next) => {
  const requestId = context.req.header("x-request-id") ?? crypto.randomUUID();
  const startedAt = Date.now();
  context.set("requestId", requestId);
  context.header("x-request-id", requestId);

  await next();

  if (context.req.path !== "/v1/health") {
    emitOperationalEvent(context, {
      event: "http.request.completed",
      requestId,
      method: context.req.method,
      path: context.req.path,
      status: context.res.status,
      durationMs: Date.now() - startedAt,
    });
  }
});
