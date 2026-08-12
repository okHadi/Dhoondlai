import type { Env } from "../types";

export type RuntimeConfig = {
  environment: string;
  databaseMode: "memory" | "neon" | "postgres";
  databaseUrl?: string;
  axiomDataset?: string;
  axiomToken?: string;
  axiomIngestUrl: string;
};

export function getRuntimeConfig(env: Env): RuntimeConfig {
  const databaseMode = env.DATABASE_MODE === "neon" ? "neon" : env.DATABASE_MODE === "postgres" ? "postgres" : "memory";
  const environment = env.ENVIRONMENT ?? "local";

  return {
    environment,
    databaseMode,
    databaseUrl: env.DATABASE_URL,
    axiomDataset: env.AXIOM_DATASET,
    axiomToken: env.AXIOM_TOKEN,
    axiomIngestUrl: env.AXIOM_INGEST_URL ?? "https://api.axiom.co/v1/datasets",
  };
}

export function assertDatabaseConfiguration(config: RuntimeConfig): void {
  if (config.environment !== "production") return;

  if (config.databaseMode !== "neon" || !config.databaseUrl) {
    throw new Error(
      "Production requires DATABASE_MODE=neon and a configured DATABASE_URL",
    );
  }
}
