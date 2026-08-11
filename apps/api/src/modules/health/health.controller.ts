import type { Context } from "hono";
import type { Env, Variables } from "../../types";
import { HealthService } from "./health.service";

export function getHealth(
  context: Context<{ Bindings: Env; Variables: Variables }>,
) {
  return context.json({
    success: true,
    status: 200,
    data: new HealthService(context.env).status(),
  });
}
