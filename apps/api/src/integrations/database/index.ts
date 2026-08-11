import type { Env } from "../../types";
import {
  assertDatabaseConfiguration,
  getRuntimeConfig,
} from "../../config/environment";
import { MemoryProductRepository } from "./memory-product.repository";
import { NeonProductRepository } from "./neon-product.repository";
import { MemoryScraperStatusRepository } from "./memory-scraper-status.repository";
import { NeonScraperStatusRepository } from "./neon-scraper-status.repository";
import type { ProductRepository } from "./product.repository";
import type { ScraperStatusRepository } from "./scraper-status.repository";

export function createProductRepository(env: Env): ProductRepository {
  const config = getRuntimeConfig(env);
  assertDatabaseConfiguration(config);

  if (config.databaseMode === "neon" && config.databaseUrl) {
    return new NeonProductRepository(config.databaseUrl);
  }

  return new MemoryProductRepository();
}

export function createScraperStatusRepository(
  env: Env,
): ScraperStatusRepository {
  const config = getRuntimeConfig(env);
  assertDatabaseConfiguration(config);

  if (config.databaseMode === "neon" && config.databaseUrl) {
    return new NeonScraperStatusRepository(config.databaseUrl);
  }

  return new MemoryScraperStatusRepository();
}
