import {
  Banknote,
  CheckCheck,
  CircleAlert,
  CircleCheck,
  CircleX,
  FileText,
  Landmark,
  type LucideIcon,
  Send,
  ShieldCheck,
  Star,
  Truck,
  Upload,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { formatDateTime } from "@/features/deals/format";
import type { DealEvent, DealEventType } from "@/features/deals/types";

const EVENT_ICONS: Record<DealEventType, LucideIcon> = {
  introduction_requested: Send,
  introduction_accepted: CircleCheck,
  terms_accepted: ShieldCheck,
  terms_accepted_by_party: ShieldCheck,
  contact_revealed: CircleCheck,
  deal_created: FileText,
  deal_status_changed: FileText,
  milestone_funded: Landmark,
  milestone_status_changed: Upload,
  milestone_submitted: Upload,
  milestone_accepted: CheckCheck,
  milestone_released: Banknote,
  payment_received: Banknote,
  payment_released: Banknote,
  deal_delivered: Truck,
  deal_completed: CircleCheck,
  deal_cancelled: CircleX,
  dispute_opened: CircleAlert,
  commission_invoiced: Landmark,
  review_published: Star,
  review_created: Star,
};

type Props = {
  events: DealEvent[];
};

function DealTimeline({ events }: Props) {
  const t = useTranslations("Deals.deal.timeline");
  const locale = useLocale();
  const titleId = useId();
  const sorted = [...events].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-xl border border-border bg-surface p-5 shadow-xs"
    >
      <h2 id={titleId} className="text-h3">
        {t("title")}
      </h2>

      {sorted.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ol className="mt-4 flex flex-col">
          {sorted.map((event, index) => {
            const Icon = EVENT_ICONS[event.type];

            return (
              <li key={event.id} className="flex gap-3 pb-4 last:pb-0">
                <div className="flex flex-col items-center">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full border border-border bg-surface-subtle text-muted-foreground">
                    <Icon
                      aria-hidden="true"
                      className="size-3.5"
                      strokeWidth={1.75}
                    />
                  </span>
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
            );
          })}
        </ol>
      )}
    </section>
  );
}

export { DealTimeline };
