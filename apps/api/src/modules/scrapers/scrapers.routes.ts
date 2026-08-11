import { Hono } from "hono";
import type { Env, Variables } from "../../types";
import { listScraperStatus } from "./scrapers.controller";

export const scrapersRoutes = new Hono<{
  Bindings: Env;
  Variables: Variables;
}>().get("/status", listScraperStatus);
