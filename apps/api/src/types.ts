export type Env = {
  ENVIRONMENT?: string;
  DATABASE_MODE?: "memory" | "neon" | string;
  DATABASE_URL?: string;
  DATABASE?: Hyperdrive;
  AXIOM_DATASET?: string;
  AXIOM_TOKEN?: string;
  AXIOM_INGEST_URL?: string;
  PUBLIC_FORM_RATE_LIMIT?: {
    limit(options: { key: string }): Promise<{ success: boolean }>;
  };
  PUBLIC_WEB_ORIGIN?: string;
};

export type Variables = {
  requestId: string;
};
