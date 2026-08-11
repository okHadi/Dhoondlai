import type {
  ScraperStatus,
  ScraperStatusRepository,
} from "../../integrations/database/scraper-status.repository";

export class ScrapersService {
  constructor(private readonly repository: ScraperStatusRepository) {}

  listStatus(): Promise<ScraperStatus[]> {
    return this.repository.list();
  }
}
