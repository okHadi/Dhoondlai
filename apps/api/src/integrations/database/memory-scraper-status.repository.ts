import type {
  ScraperStatus,
  ScraperStatusRepository,
} from "./scraper-status.repository";

export class MemoryScraperStatusRepository implements ScraperStatusRepository {
  async list(): Promise<ScraperStatus[]> {
    return [
      {
        vendor: "example",
        displayName: "Example vendor",
        enabled: false,
        lastStatus: "never_run",
        lastAttemptAt: null,
        lastSuccessAt: null,
        staleAfterDays: 7,
        isStale: true,
        lastError: null,
      },
    ];
  }
}
