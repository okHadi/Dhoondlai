import type { Context } from "hono";
import { getRuntimeConfig } from "../../config/environment";
import type { Env, Variables } from "../../types";

type LogContext = Context<{ Bindings: Env; Variables: Variables }>;

type OperationalEvent = {
  event: string;
  environment?: string;
  requestId?: string;
  method?: string;
  path?: string;
  status?: number;
  durationMs?: number;
  errorType?: string;
};

export function emitOperationalEvent(
  context: LogContext,
  event: OperationalEvent,
): void {
  const config = getRuntimeConfig(context.env);
  const payload = {
    ...event,
    product: "dhoondlai",
    service: "api",
    timestamp: new Date().toISOString(),
  };

  console.info(JSON.stringify(payload));

  if (!config.axiomDataset || !config.axiomToken) return;

  const ingestUrl = `${config.axiomIngestUrl.replace(/\/$/, "")}/${encodeURIComponent(config.axiomDataset)}/ingest`;
  context.executionCtx.waitUntil(
    fetch(ingestUrl, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.axiomToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify([payload]),
    }).catch(() => undefined),
  );
}
