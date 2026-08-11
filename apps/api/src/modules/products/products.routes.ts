import { Hono } from "hono";
import type { Env, Variables } from "../../types";
import { listProducts } from "./products.controller";

export const productsRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>().get("/", listProducts);
