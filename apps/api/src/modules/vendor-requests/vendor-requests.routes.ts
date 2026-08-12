import { Hono } from "hono";
import type { Env, Variables } from "../../types";
import { publicFormRateLimit } from "../../middlewares/public-form-rate-limit.middleware";
import { createVendorRequest } from "./vendor-requests.controller";

export const vendorRequestRoutes = new Hono<{ Bindings: Env; Variables: Variables }>().post("/", publicFormRateLimit, createVendorRequest);
