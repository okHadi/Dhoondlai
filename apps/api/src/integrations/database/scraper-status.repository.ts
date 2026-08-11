export type ScraperStatus = {
  vendor: string;
  displayName: string;
  enabled: boolean;
  lastStatus: "never_run" | "running" | "succeeded" | "failed";
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  staleAfterDays: number;
  isStale: boolean;
  lastError: string | null;
};

export interface ScraperStatusRepository {
  list(): Promise<ScraperStatus[]>;
}
