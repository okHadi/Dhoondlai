import { vendorRequestSchema } from "@dhoondlai/contracts";
import type { Context } from "hono";
import type { Env, Variables } from "../../types";
import { createCatalogRepository } from "../../integrations/database";
import { DuplicateVendorRequestError } from "../../integrations/database/catalog.repository";

function allowedOrigin(origin: string | undefined, env: Env): boolean {
  if (!origin) return true;
  const configured = env.PUBLIC_WEB_ORIGIN?.split(",").map((value) => value.trim()).filter(Boolean) ?? [];
  return [...configured, "https://dhoondlai.com", "https://www.dhoondlai.com", "http://localhost:3100"].includes(origin);
}

export async function createVendorRequest(context: Context<{ Bindings: Env; Variables: Variables }>) {
  if (!allowedOrigin(context.req.header("origin"), context.env)) {
    return context.json({ success: false, status: 403, message: "Origin is not allowed." }, 403);
  }
  const contentType = context.req.header("content-type") ?? "";
  const body = contentType.includes("application/json") ? await context.req.json().catch(() => null) : await context.req.parseBody();
  const parsed = vendorRequestSchema.safeParse(body);
  if (!parsed.success) return context.json({ success: false, status: 422, message: "Please check the vendor details", errors: parsed.error.flatten() }, 422);
  const hostname = new URL(parsed.data.websiteUrl).hostname.toLowerCase().replace(/^www\./, "");
  const dayBucket = Math.floor(Date.now() / 86_400_000);
  try {
    const data = await createCatalogRepository(context.env).createVendorRequest(parsed.data, { dedupeKey: `${hostname}:${dayBucket}` });
    return context.json({ success: true, status: 201, message: "Thanks — we will review the vendor details.", data }, 201);
  } catch (error) {
    if (error instanceof DuplicateVendorRequestError) return context.json({ success: false, status: 409, message: "We already received a request for this vendor recently." }, 409);
    throw error;
  }
}
