import type { Env } from "../../types";
import { assertDatabaseConfiguration, getRuntimeConfig } from "../../config/environment";
import { MemoryCatalogRepository } from "./memory-catalog.repository";
import { NeonCatalogRepository } from "./neon-catalog.repository";
import { PostgresCatalogRepository } from "./postgres-catalog.repository";
import type { CatalogRepository } from "./catalog.repository";

let localRepository: MemoryCatalogRepository | undefined;

export function createCatalogRepository(env: Env): CatalogRepository {
  const config = getRuntimeConfig(env);
  assertDatabaseConfiguration(config);
  if (config.databaseMode === "neon") {
    if (!config.databaseUrl) throw new Error("DATABASE_MODE=neon requires DATABASE_URL");
    return new NeonCatalogRepository(config.databaseUrl);
  }
  if (config.databaseMode === "postgres") {
    if (!env.DATABASE?.connectionString) throw new Error("DATABASE_MODE=postgres requires the DATABASE Hyperdrive binding");
    return new PostgresCatalogRepository(env.DATABASE.connectionString);
  }
  localRepository ??= new MemoryCatalogRepository();
  return localRepository;
}
