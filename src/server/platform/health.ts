// Verificação de saúde reutilizável por liveness/readiness.
// O relatório nunca inclui mensagens de erro, stacks ou credenciais: apenas o
// estado de cada check. Detalhes ficam nos logs do servidor.

export type HealthCheckName = string;
export type HealthCheckStatus = "ok" | "error";

export type HealthReport = {
  status: "ok" | "degraded";
  checks: Record<HealthCheckName, HealthCheckStatus>;
  timestamp: string;
  durationMs: number;
};

export type HealthCheck = () => Promise<void>;

export type HealthCheckOptions = {
  timeoutMs?: number;
};

export const DEFAULT_HEALTH_TIMEOUT_MS = 3_000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("health_check_timeout"));
    }, timeoutMs);
  });

  return Promise.race([promise, timeout]).finally(() => {
    if (timer) {
      clearTimeout(timer);
    }
  });
}

export async function runHealthChecks(
  checks: Record<HealthCheckName, HealthCheck>,
  options: HealthCheckOptions = {},
): Promise<HealthReport> {
  const startedAt = Date.now();
  const timeoutMs = options.timeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS;

  const entries = await Promise.all(
    Object.entries(checks).map(async ([name, check]) => {
      try {
        await withTimeout(check(), timeoutMs);
        return [name, "ok"] as const;
      } catch {
        return [name, "error"] as const;
      }
    }),
  );

  const results = Object.fromEntries(entries) as Record<
    HealthCheckName,
    HealthCheckStatus
  >;
  const healthy = entries.every(([, status]) => status === "ok");

  return {
    status: healthy ? "ok" : "degraded",
    checks: results,
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
  };
}

export function healthStatusCode(report: HealthReport): 200 | 503 {
  return report.status === "ok" ? 200 : 503;
}
