import type { Env } from "../../types";
import { assertDatabaseConfiguration, getRuntimeConfig } from "../../config/environment";
import { MemoryCatalogRepository } from "./memory-catalog.repository";
import { NeonCatalogRepository } from "./neon-catalog.repository";
import type { CatalogRepository } from "./catalog.repository";

let localRepository: MemoryCatalogRepository | undefined;

export function createCatalogRepository(env: Env): CatalogRepository {
  const config = getRuntimeConfig(env);
  assertDatabaseConfiguration(config);
  if (config.databaseMode === "neon" && config.databaseUrl) return new NeonCatalogRepository(config.databaseUrl);
  localRepository ??= new MemoryCatalogRepository();
  return localRepository;
}
