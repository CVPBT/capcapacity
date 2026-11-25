import { cn } from "cn";

type ListingQuotaProps = {
  used: number;
  limit: number;
  label: string;
  className?: string;
};

/**
 * Quota do plano em forma de trilho segmentado. O texto continua a ser a
 * fonte de verdade (leitores de ecrã e testes); os segmentos são decorativos.
 */
function ListingQuota({ used, limit, label, className }: ListingQuotaProps) {
  const safeLimit = Math.max(0, limit);
  const safeUsed = Math.max(0, Math.min(used, safeLimit));
  const percentage =
    safeLimit > 0 ? Math.min(100, (safeUsed / safeLimit) * 100) : 0;
  const segments =
    safeLimit > 0 && safeLimit <= 12
      ? Array.from({ length: safeLimit }, (_, index) => index)
      : [];

  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", className)}>
      {segments.length > 0 ? (
        <span aria-hidden="true" className="flex shrink-0 items-center gap-1">
          {segments.map((segment) => (
            <span
              key={`quota-${segment}`}
              className={cn(
                "h-1.5 w-4 rounded-full transition-colors",
                segment < safeUsed ? "bg-primary" : "bg-border",
              )}
            />
          ))}
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-border"
        >
          <span
            className="block h-full bg-primary"
            style={{ width: `${percentage}%` }}
          />
        </span>
      )}
      <span className="truncate text-xs text-muted-foreground tabular-nums">
        {label}
      </span>
    </div>
  );
}

export { ListingQuota };
