import { productListQuerySchema } from "@dhoondlai/contracts";
import type { Context } from "hono";
import type { Env, Variables } from "../../types";
import { createCatalogRepository } from "../../integrations/database";

export async function listProducts(context: Context<{ Bindings: Env; Variables: Variables }>) {
  const parsed = productListQuerySchema.safeParse(context.req.query());
  if (!parsed.success) return context.json({ success: false, status: 422, message: "Invalid product query", errors: parsed.error.flatten() }, 422);
  const data = await createCatalogRepository(context.env).list(parsed.data);
  return context.json({ success: true, status: 200, data });
}

export async function getProduct(context: Context<{ Bindings: Env; Variables: Variables }>) {
  const slug = context.req.param("slug");
  const product = await createCatalogRepository(context.env).detail(slug);
  if (!product) return context.json({ success: false, status: 404, message: "Product not found" }, 404);
  return context.json({ success: true, status: 200, data: product });
}
