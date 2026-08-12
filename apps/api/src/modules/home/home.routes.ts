import { Hono } from "hono";
import type { Env, Variables } from "../../types";
import { getHome } from "./home.controller";

export const homeRoutes = new Hono<{ Bindings: Env; Variables: Variables }>().get("/", getHome);
