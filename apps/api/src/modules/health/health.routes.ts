import { Hono } from "hono";
import type { Env, Variables } from "../../types";
import { getHealth } from "./health.controller";

export const healthRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>().get("/", getHealth);
