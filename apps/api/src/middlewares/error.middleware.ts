import type { ErrorHandler } from "hono";
import type { Env, Variables } from "../types";
import { emitOperationalEvent } from "../integrations/observability";

export const errorMiddleware: ErrorHandler<{
  Bindings: Env;
  Variables: Variables;
}> = (error, context) => {
  emitOperationalEvent(context, {
    event: "http.request.failed",
    requestId: context.get("requestId"),
    method: context.req.method,
    path: context.req.path,
    status: 500,
    errorType: error.name,
  });

  return context.json(
    {
      success: false,
      status: 500,
      message: "Internal server error",
    },
    500,
  );
};
