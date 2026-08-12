import { z } from "zod";

export const availabilitySchema = z.enum([
  "in_stock",
  "low_stock",
  "out_of_stock",
  "backorder",
  "call_for_price",
  "unknown",
]);
export type Availability = z.infer<typeof availabilitySchema>;

export const productOfferSchema = z.object({
  id: z.string(),
  vendor: z.string(),
  vendorName: z.string(),
  title: z.string(),
  url: z.url(),
  imageUrl: z.url().optional(),
  price: z.number().nonnegative().nullable(),
  currency: z.string().length(3),
  availability: availabilitySchema,
  condition: z.enum(["new", "used", "refurbished", "open_box", "unknown"]),
  warranty: z.string().nullable(),
  observedAt: z.iso.datetime(),
  isFresh: z.boolean(),
});
export type ProductOffer = z.infer<typeof productOfferSchema>;

export const productSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  imageUrl: z.string().optional(),
  brand: z.string().nullable(),
  model: z.string().nullable(),
  category: z.string(),
  description: z.string().nullable(),
  specs: z.record(z.string(), z.string()),
  lowestPrice: z.number().nonnegative().nullable(),
  highestPrice: z.number().nonnegative().nullable(),
  currency: z.string().length(3),
  offerCount: z.number().int().nonnegative(),
  availability: availabilitySchema.optional(),
  priceTrend: z
    .object({
      days: z.number().int().positive(),
      low: z.number().nonnegative().nullable(),
      high: z.number().nonnegative().nullable(),
    })
    .optional(),
  observedAt: z.iso.datetime(),
  offers: z.array(productOfferSchema).optional(),
});
export type Product = z.infer<typeof productSchema>;

export const productListQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional(),
    category: z.string().trim().max(80).optional(),
    vendor: z.string().trim().max(80).optional(),
    availability: availabilitySchema.optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    sort: z
      .enum(["best_value", "lowest_price", "newest"])
      .default("best_value"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(24),
  })
  .superRefine((value, context) => {
    if (
      value.minPrice !== undefined &&
      value.maxPrice !== undefined &&
      value.minPrice > value.maxPrice
    ) {
      context.addIssue({
        code: "custom",
        path: ["maxPrice"],
        message: "maxPrice must be greater than or equal to minPrice",
      });
    }
  });
export type ProductListQuery = z.infer<typeof productListQuerySchema>;

export const productListResponseSchema = z.object({
  items: z.array(productSchema),
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
  facets: z.object({
    categories: z.array(
      z.object({ key: z.string(), label: z.string(), count: z.number().int() }),
    ),
    vendors: z.array(
      z.object({ key: z.string(), label: z.string(), count: z.number().int() }),
    ),
    price: z.object({
      min: z.number().nonnegative().nullable(),
      max: z.number().nonnegative().nullable(),
    }),
  }),
});
export type ProductListResponse = z.infer<typeof productListResponseSchema>;

export const scraperRunStatusSchema = z.enum([
  "queued",
  "running",
  "succeeded",
  "failed",
  "stale",
]);
export type ScraperRunStatus = z.infer<typeof scraperRunStatusSchema>;

export const publicVendorStatusSchema = z.union([
  scraperRunStatusSchema,
  z.literal("borked"),
]);

export const scraperStatusSchema = z.object({
  vendor: z.string(),
  displayName: z.string(),
  websiteUrl: z.url().optional(),
  enabled: z.boolean(),
  lastStatus: publicVendorStatusSchema,
  lastAttemptAt: z.iso.datetime().nullable(),
  lastSuccessAt: z.iso.datetime().nullable(),
  staleAfterDays: z.number().int().positive(),
  isStale: z.boolean(),
  listingCount: z.number().int().nonnegative(),
});
export type ScraperStatus = z.infer<typeof scraperStatusSchema>;

export const scraperRunSchema = z.object({
  runId: z.string(),
  vendor: z.string(),
  status: scraperRunStatusSchema,
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  recordsScraped: z.number().int().nonnegative(),
  recordsPublished: z.number().int().nonnegative(),
  errorMessage: z.string().nullable(),
});
export type ScraperRun = z.infer<typeof scraperRunSchema>;

export const vendorRequestSchema = z.object({
  vendorName: z.string().trim().min(2).max(120),
  websiteUrl: z
    .url()
    .refine(
      (value) => new URL(value).protocol === "https:",
      "Use an HTTPS website URL",
    ),
  city: z.string().trim().min(2).max(80),
  contactEmail: z.email().max(180).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  turnstileToken: z.string().max(2048).optional(),
});
export type VendorRequestInput = z.infer<typeof vendorRequestSchema>;

export const homeResponseSchema = z.object({
  categories: z.array(
    z.object({ key: z.string(), label: z.string(), count: z.number().int() }),
  ),
  latest: z.array(productSchema),
  vendors: z.array(scraperStatusSchema),
});
export type HomeResponse = z.infer<typeof homeResponseSchema>;

export type SuccessResponse<T> = { success: true; status: number; data: T };
export type ProblemResponse = {
  success: false;
  status: number;
  message: string;
  errors?: unknown;
};
