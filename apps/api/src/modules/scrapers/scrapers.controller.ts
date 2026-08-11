import type { Context } from "hono";
import type { Env, Variables } from "../../types";
import { createScraperStatusRepository } from "../../integrations/database";
import { ScrapersService } from "./scrapers.service";

export async function listScraperStatus(
  context: Context<{ Bindings: Env; Variables: Variables }>,
) {
  const data = await new ScrapersService(
    createScraperStatusRepository(context.env),
  ).listStatus();
  return context.json({ success: true, status: 200, data });
}
