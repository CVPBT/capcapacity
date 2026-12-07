import { useLocale, useTranslations } from "next-intl";
import { formatDateTime } from "@/features/deals/format";
import type { DealEvent } from "@/features/deals/types";

type Props = {
  events: DealEvent[];
};

/**
 * Read-only audit timeline for the admin detail page. It reuses the deal
 * event labels but has no client hooks, so it can render entirely on the
 * server with the rest of the admin record.
 */
function AdminDealTimeline({ events }: Props) {
  const t = useTranslations("Deals.deal.timeline");
  const tAdmin = useTranslations("AdminDeals");
  const locale = useLocale();
  const sorted = [...events].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return (
    <section className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6">
      <div className="border-b border-border pb-4">
        <h2 className="text-h3">{tAdmin("timelineTitle")}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {tAdmin("timelineDescription")}
        </p>
      </div>

      {sorted.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {tAdmin("timelineEmpty")}
        </p>
      ) : (
        <ol className="mt-4 flex flex-col">
          {sorted.map((event, index) => (
            <li key={event.id} className="flex gap-3 pb-4 last:pb-0">
              <div className="flex flex-col items-center">
                <span
                  aria-hidden="true"
                  className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
                />
                {index < sorted.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="mt-1 w-px flex-1 bg-border"
                  />
                ) : null}
              </div>

              <div className="min-w-0 pb-1">
                <p className="text-sm font-medium text-foreground">
                  {t(`events.${event.type}`)}
                </p>
                {event.payload?.milestoneTitle ? (
                  <p className="mt-0.5 text-xs text-foreground">
                    {event.payload.milestoneTitle}
                  </p>
                ) : null}
                {event.payload?.amount ? (
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {event.payload.amount}
                  </p>
                ) : null}
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {event.actorOrganizationName ? (
                    <>
                      {t("by", { organization: event.actorOrganizationName })}
                      {" · "}
                    </>
                  ) : null}
                  <time dateTime={event.createdAt}>
                    {formatDateTime(event.createdAt, locale)}
                  </time>
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export { AdminDealTimeline };
