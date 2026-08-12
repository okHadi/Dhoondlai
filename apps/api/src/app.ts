import { cors } from "hono/cors";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import { errorMiddleware } from "./middlewares/error.middleware";
import { notFoundMiddleware } from "./middlewares/not-found.middleware";
import { requestContextMiddleware } from "./middlewares/request-context.middleware";
import { apiRoutes } from "./routes";
import type { Env, Variables } from "./types";

export const app = new Hono<{ Bindings: Env; Variables: Variables }>();

app.use("*", secureHeaders());
app.use("*", bodyLimit({ maxSize: 64 * 1024, onError: (context) => context.json({ success: false, status: 413, message: "Request body is too large" }, 413) }));
app.use(
  "*",
  cors({
    origin: (origin, context) => {
      const configured = context.env.PUBLIC_WEB_ORIGIN?.split(",").map((value: string) => value.trim()).filter(Boolean) ?? [];
      const allowed = [...configured, "https://dhoondlai.com", "https://www.dhoondlai.com", "http://localhost:3200"];
      return !origin || allowed.includes(origin) ? origin : undefined;
    },
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["content-type", "x-request-id"],
  }),
);
app.use("*", requestContextMiddleware);
app.route("/v1", apiRoutes);
app.notFound(notFoundMiddleware);
app.onError(errorMiddleware);
