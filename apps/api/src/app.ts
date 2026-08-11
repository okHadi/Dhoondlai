import { cors } from "hono/cors";
import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { errorMiddleware } from "./middlewares/error.middleware";
import { notFoundMiddleware } from "./middlewares/not-found.middleware";
import { requestContextMiddleware } from "./middlewares/request-context.middleware";
import { apiRoutes } from "./routes";
import type { Env, Variables } from "./types";

export const app = new Hono<{ Bindings: Env; Variables: Variables }>();

app.use("*", secureHeaders());
app.use("*", cors({ origin: "*", allowMethods: ["GET", "OPTIONS"] }));
app.use("*", requestContextMiddleware);
app.route("/v1", apiRoutes);
app.notFound(notFoundMiddleware);
app.onError(errorMiddleware);
