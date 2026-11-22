import { getPrisma } from "@/server/db/client";
import { type HealthReport, runHealthChecks } from "@/server/platform/health";

// Readiness: a app só está pronta quando consegue falar com a base de dados.
export async function databaseHealthReport(): Promise<HealthReport> {
  return runHealthChecks({
    database: async () => {
      await getPrisma().$queryRaw`SELECT 1`;
    },
  });
}
