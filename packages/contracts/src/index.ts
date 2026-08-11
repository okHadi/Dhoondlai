import { z } from "zod";

export const productSchema = z.object({
  id: z.string(),
  vendor: z.string(),
  title: z.string(),
  url: z.url(),
  price: z.number().nonnegative().nullable(),
  currency: z.string().length(3).nullable(),
  observedAt: z.iso.datetime(),
});

export type Product = z.infer<typeof productSchema>;

export const productListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  vendor: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ProductListQuery = z.infer<typeof productListQuerySchema>;

export const scraperRunStatusSchema = z.enum([
  "queued",
  "running",
  "succeeded",
  "failed",
  "stale",
]);

export type ScraperRunStatus = z.infer<typeof scraperRunStatusSchema>;

export const scraperRunSchema = z.object({
  runId: z.string(),
  vendor: z.string(),
  status: scraperRunStatusSchema,
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  records: z.number().int().nonnegative(),
  errorMessage: z.string().nullable(),
});

export type ScraperRun = z.infer<typeof scraperRunSchema>;

export type SuccessResponse<T> = {
  success: true;
  status: number;
  data: T;
};

export type ProblemResponse = {
  success: false;
  status: number;
  message: string;
  errors?: unknown;
};
