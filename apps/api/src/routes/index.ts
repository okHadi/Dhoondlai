import { Hono } from "hono";
import type { Env, Variables } from "../types";
import { healthRoutes } from "../modules/health/health.routes";
import { homeRoutes } from "../modules/home/home.routes";
import { productsRoutes } from "../modules/products/products.routes";
import { scrapersRoutes } from "../modules/scrapers/scrapers.routes";
import { vendorRequestRoutes } from "../modules/vendor-requests/vendor-requests.routes";

export const apiRoutes = new Hono<{ Bindings: Env; Variables: Variables }>();
apiRoutes.route("/health", healthRoutes);
apiRoutes.route("/home", homeRoutes);
apiRoutes.route("/products", productsRoutes);
apiRoutes.route("/catalog/products", productsRoutes);
apiRoutes.route("/scrapers", scrapersRoutes);
apiRoutes.route("/vendors", scrapersRoutes);
apiRoutes.route("/vendor-requests", vendorRequestRoutes);
