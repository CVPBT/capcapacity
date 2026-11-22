// Rate limiting simples em memória (por processo).
//
// Decisão D25: intencional para a instância única de D33. Limitações:
// - com N instâncias, o limite efetivo é ~N×;
// - os contadores reiniciam em cada deploy;
// - não protege contra ataques distribuídos.
// Antes de escalar horizontalmente, migrar para PostgreSQL/Redis (runbook §9.2).
type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();
const SWEEP_THRESHOLD = 5_000;

function sweep(now: number) {
  if (buckets.size < SWEEP_THRESHOLD) {
    return;
  }

  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  }
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: boolean; retryAfterMs: number } {
  const now = Date.now();
  sweep(now);

  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterMs: 0 };
  }

  if (bucket.count >= limit) {
    return { ok: false, retryAfterMs: bucket.resetAt - now };
  }

  bucket.count += 1;
  return { ok: true, retryAfterMs: 0 };
}

// Usado nos testes para isolar o estado entre casos.
export function resetRateLimit(): void {
  buckets.clear();
}
