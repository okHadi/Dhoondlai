import { createMiddleware } from "hono/factory";
import type { Env, Variables } from "../types";

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 5;
const attempts = new Map<string, { startedAt: number; count: number }>();

export const publicFormRateLimit = createMiddleware<{
  Bindings: Env;
  Variables: Variables;
}>(async (context, next) => {
  const now = Date.now();
  const key = context.req.header("cf-connecting-ip") ?? context.req.header("x-forwarded-for")?.split(",", 1)[0]?.trim() ?? "unknown";
  if (context.env.PUBLIC_FORM_RATE_LIMIT) {
    try {
      const decision = await context.env.PUBLIC_FORM_RATE_LIMIT.limit({ key: `vendor-request:${key}` });
      if (!decision.success) {
        context.header("retry-after", "60");
        return context.json({ success: false, status: 429, message: "Too many requests. Please try again shortly." }, 429);
      }
    } catch {
      // A configured platform limiter is part of the abuse boundary. Fail
      // closed instead of silently falling back to an isolate-local counter.
      return context.json({ success: false, status: 503, message: "The request form is temporarily unavailable." }, 503);
    }
    await next();
    return;
  }
  const previous = attempts.get(key);
  if (!previous || now - previous.startedAt >= WINDOW_MS) {
    attempts.set(key, { startedAt: now, count: 1 });
  } else if (previous.count >= MAX_REQUESTS) {
    context.header("retry-after", "60");
    return context.json({ success: false, status: 429, message: "Too many requests. Please try again shortly." }, 429);
  } else {
    previous.count += 1;
  }

  // Keep the best-effort isolate-local map bounded during long-lived workers.
  if (attempts.size > 2_000) {
    for (const [entryKey, entry] of attempts) if (now - entry.startedAt >= WINDOW_MS) attempts.delete(entryKey);
  }
  await next();
});
