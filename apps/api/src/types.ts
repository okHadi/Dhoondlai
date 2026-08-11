export type Env = {
  ENVIRONMENT?: string;
  DATABASE_MODE?: "memory" | "neon" | string;
  DATABASE_URL?: string;
  AXIOM_DATASET?: string;
  AXIOM_TOKEN?: string;
  AXIOM_INGEST_URL?: string;
};

export type Variables = {
  requestId: string;
};
