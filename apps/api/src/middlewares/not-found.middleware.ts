import type { NotFoundHandler } from "hono";
import type { Env, Variables } from "../types";

export const notFoundMiddleware: NotFoundHandler<{
  Bindings: Env;
  Variables: Variables;
}> = (context) =>
  context.json(
    {
      success: false,
      status: 404,
      message: "Route not found",
    },
    404,
  );
