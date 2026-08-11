import { neon } from "@neondatabase/serverless";
import type {
  ScraperStatus,
  ScraperStatusRepository,
} from "./scraper-status.repository";

type StatusRow = {
  vendor_key: string;
  display_name: string;
  enabled: boolean;
  last_status: ScraperStatus["lastStatus"];
  last_attempt_at: string | null;
  last_success_at: string | null;
  stale_after_days: number;
  last_error: string | null;
};

export class NeonScraperStatusRepository implements ScraperStatusRepository {
  constructor(private readonly databaseUrl: string) {}

  async list(): Promise<ScraperStatus[]> {
    const sql = neon(this.databaseUrl);
    const rows = (await sql`
      select vendor_key, display_name, enabled, last_status, last_attempt_at,
             last_success_at, stale_after_days, last_error
      from scraper_vendors
      order by display_name asc
    `) as StatusRow[];

    return rows.map((row) => ({
      vendor: row.vendor_key,
      displayName: row.display_name,
      enabled: row.enabled,
      lastStatus: row.last_status,
      lastAttemptAt: row.last_attempt_at,
      lastSuccessAt: row.last_success_at,
      staleAfterDays: row.stale_after_days,
      isStale:
        !row.last_success_at ||
        Date.now() - new Date(row.last_success_at).getTime() >
          row.stale_after_days * 86_400_000,
      lastError: row.last_error,
    }));
  }
}
