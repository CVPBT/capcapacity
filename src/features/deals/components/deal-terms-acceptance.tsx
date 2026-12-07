"use client";

import { CircleCheck, Clock, ShieldCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DealTermsDialog } from "@/features/deals/components/deal-terms-dialog";
import { TermsSummary } from "@/features/deals/components/terms-summary";
import type { ActionResult } from "@/features/deals/errors";
import { formatDate } from "@/features/deals/format";
import type { DealDetail, DealTerms } from "@/features/deals/types";

type Props = {
  deal: DealDetail;
  terms: DealTerms;
  onAccept: () => Promise<ActionResult>;
};

/**
 * Estado DRAFT de um negócio: cada parte tem de aceitar os termos antes de os
 * milestones e o pagamento ficarem visíveis. O servidor é a fonte de verdade
 * (`buyerTermsAcceptedAt`/`supplierTermsAcceptedAt`).
 */
function DealTermsAcceptance({ deal, terms, onAccept }: Props) {
  const t = useTranslations("Deals.deal.dealTerms");
  const tDeals = useTranslations("Deals");
  const locale = useLocale();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const viewerAcceptedAt =
    deal.viewerRole === "buyer"
      ? deal.buyerTermsAcceptedAt
      : deal.supplierTermsAcceptedAt;

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="flex max-w-[65ch] flex-col gap-1">
          <h2 id={titleId} className="flex items-center gap-2 text-h3">
            <ShieldCheck aria-hidden="true" className="size-5 text-primary" />
            {t("title")}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("description")}
          </p>
        </div>
        <Badge variant="warning">{tDeals("status.deal.draft")}</Badge>
      </div>

      <div className="pt-4">
        <ul className="flex flex-col gap-2 text-sm">
          <AcceptanceState
            organizationName={deal.buyerOrganization.name}
            acceptedAt={deal.buyerTermsAcceptedAt}
          />
          <AcceptanceState
            organizationName={deal.supplierOrganization.name}
            acceptedAt={deal.supplierTermsAcceptedAt}
          />
        </ul>

        <TermsSummary terms={terms} className="mt-4" />

        <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
          {viewerAcceptedAt ? (
            <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
              <Clock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              {t("waiting", {
                date: formatDate(viewerAcceptedAt, locale),
              })}
            </p>
          ) : (
            <Button
              type="button"
              size="sm"
              className="w-fit"
              onClick={() => setOpen(true)}
            >
              <ShieldCheck aria-hidden="true" />
              {t("acceptCta")}
            </Button>
          )}
        </div>
      </div>

      <DealTermsDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("dialogTitle")}
        description={t("dialogDescription")}
        confirmLabel={t("acceptCta")}
        terms={terms}
        onConfirm={onAccept}
      />
    </section>
  );
}

function AcceptanceState({
  organizationName,
  acceptedAt,
}: {
  organizationName: string;
  acceptedAt: string | null;
}) {
  const t = useTranslations("Deals.deal.dealTerms");
  const locale = useLocale();

  return (
    <li className="flex flex-wrap items-center gap-2">
      {acceptedAt ? (
        <CircleCheck
          aria-hidden="true"
          className="size-4 shrink-0 text-success"
        />
      ) : (
        <Clock aria-hidden="true" className="size-4 shrink-0 text-warning" />
      )}
      <span className="font-medium text-foreground">{organizationName}</span>
      <span className="text-muted-foreground">
        {acceptedAt
          ? t("acceptedOn", { date: formatDate(acceptedAt, locale) })
          : t("pending")}
      </span>
    </li>
  );
}

export { DealTermsAcceptance };
