import { productListQuerySchema } from "@dhoondlai/contracts";
import type { Context } from "hono";
import type { Env, Variables } from "../../types";
import { createProductRepository } from "../../integrations/database";
import { ProductsService } from "./products.service";

export async function listProducts(
  context: Context<{ Bindings: Env; Variables: Variables }>,
) {
  const parsed = productListQuerySchema.safeParse(context.req.query());
  if (!parsed.success) {
    return context.json(
      {
        success: false,
        status: 422,
        message: "Invalid product query",
        errors: parsed.error.flatten(),
      },
      422,
    );
  }

  const products = await new ProductsService(
    createProductRepository(context.env),
  ).list(parsed.data);
  return context.json({ success: true, status: 200, data: products });
}
