import { Hono } from "hono";
import type { Env, Variables } from "../types";
import { healthRoutes } from "../modules/health/health.routes";
import { productsRoutes } from "../modules/products/products.routes";
import { scrapersRoutes } from "../modules/scrapers/scrapers.routes";

export const apiRoutes = new Hono<{ Bindings: Env; Variables: Variables }>();
apiRoutes.route("/health", healthRoutes);
apiRoutes.route("/products", productsRoutes);
apiRoutes.route("/scrapers", scrapersRoutes);
