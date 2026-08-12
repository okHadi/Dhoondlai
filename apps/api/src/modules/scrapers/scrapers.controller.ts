import type { Context } from "hono";
import type { Env, Variables } from "../../types";
import { createCatalogRepository } from "../../integrations/database";

export async function listScraperStatus(context: Context<{ Bindings: Env; Variables: Variables }>) {
  const data = await createCatalogRepository(context.env).listVendors();
  return context.json({ success: true, status: 200, data });
}
