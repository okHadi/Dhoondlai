import type { Env } from "../../types";
import {
  assertDatabaseConfiguration,
  getRuntimeConfig,
} from "../../config/environment";

export class HealthService {
  constructor(private readonly env: Env) {}

  status() {
    const config = getRuntimeConfig(this.env);
    assertDatabaseConfiguration(config);

    return {
      service: "api",
      environment: config.environment,
      databaseMode: config.databaseMode,
      timestamp: new Date().toISOString(),
    };
  }
}
