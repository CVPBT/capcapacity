"use client";

import { Banknote, CircleCheck, Clock, Lock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  canMarkPayment,
  nextPaymentAction,
  type PaymentAction,
} from "@/features/admin/deals/summary";
import { trpcErrorCode } from "@/features/deals/errors";
import { formatDate, formatMoney } from "@/features/deals/format";
import type {
  DealStatus,
  Milestone,
  MilestoneStatus,
} from "@/features/deals/types";
import { useRouter } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

type BadgeVariant =
  | "neutral"
  | "outline"
  | "success"
  | "warning"
  | "danger"
  | "accent";

const MILESTONE_STATUS_VARIANTS: Record<MilestoneStatus, BadgeVariant> = {
  pending: "neutral",
  funded: "accent",
  submitted: "warning",
  accepted: "success",
  released: "success",
  disputed: "danger",
};

const KNOWN_CODES = new Set([
  "BAD_REQUEST",
  "CONFLICT",
  "FORBIDDEN",
  "NOT_FOUND",
  "UNAUTHORIZED",
]);

type Props = {
  dealId: string;
  dealStatus: DealStatus;
  currency: string;
  milestones: Milestone[];
};

function paymentErrorMessage(
  error: unknown,
  t: (key: string) => string,
): string {
  const code = trpcErrorCode(error);
  return t(code && KNOWN_CODES.has(code) ? `errors.${code}` : "errors.UNKNOWN");
}

/**
 * Ações de pagamento manual do admin. Só expõe as transições que o servidor
 * aceita: PENDING -> FUNDED (`received`) e ACCEPTED -> RELEASED (`released`).
 * O resto do fluxo pertence ao fornecedor e ao comprador.
 */
function AdminDealPayments({
  dealId,
  dealStatus,
  currency,
  milestones,
}: Props) {
  const t = useTranslations("AdminDeals");
  const tStatus = useTranslations("Deals.status.milestone");
  const locale = useLocale();
  const router = useRouter();
  const utils = trpc.useUtils();
  const markPayment = trpc.admin.deals.markPayment.useMutation();
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sorted = [...milestones].sort((a, b) => a.sortOrder - b.sortOrder);

  async function mark(milestoneId: string, action: PaymentAction) {
    setPendingKey(`${milestoneId}:${action}`);
    setError(null);

    try {
      await markPayment.mutateAsync({ dealId, milestoneId, action });
      await utils.admin.deals.list.invalidate();
      router.refresh();
    } catch (markError) {
      setError(paymentErrorMessage(markError, t));
    } finally {
      setPendingKey(null);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="flex max-w-[65ch] flex-col gap-1">
          <h2 className="text-h3">{t("milestonesTitle")}</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("milestonesDescription")}
          </p>
        </div>
        <Badge variant="outline">
          {t("milestonesCount", { count: sorted.length })}
        </Badge>
      </div>

      {error ? (
        <p role="alert" className="mt-4 text-sm text-danger">
          {error}
        </p>
      ) : null}

      <ol className="mt-4 flex flex-col">
        {sorted.map((milestone, index) => {
          const action = nextPaymentAction(milestone.status);
          const allowed = action ? canMarkPayment(dealStatus, action) : false;
          const pending = pendingKey !== null;

          return (
            <li
              key={milestone.id}
              className="grid gap-3 border-t border-border py-4 first:border-t-0 first:pt-0 last:pb-0 sm:grid-cols-[1.75rem_minmax(0,1fr)_auto] sm:items-start"
            >
              <span
                aria-hidden="true"
                className="grid size-7 place-items-center rounded-full border border-border bg-surface-subtle text-xs font-semibold text-muted-foreground tabular-nums"
              >
                {index + 1}
              </span>

              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-foreground">
                  {milestone.title}
                </h3>
                {milestone.dueDate ? (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t("dueOn", {
                      date: formatDate(milestone.dueDate, locale),
                    })}
                  </p>
                ) : null}
                {milestone.acceptanceCriteria ? (
                  <div className="mt-2">
                    <p className="label-tech">{t("criteria")}</p>
                    <p className="mt-0.5 max-w-[65ch] text-xs leading-relaxed text-muted-foreground">
                      {milestone.acceptanceCriteria}
                    </p>
                  </div>
                ) : null}
                {!action ? <StatusHint status={milestone.status} /> : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-col sm:items-end">
                <span className="text-sm font-semibold text-foreground tabular-nums">
                  {formatMoney(milestone.amount, currency, locale)}
                </span>
                <Badge variant={MILESTONE_STATUS_VARIANTS[milestone.status]}>
                  {tStatus(milestone.status)}
                </Badge>

                {action && allowed ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={pending}
                    onClick={() => void mark(milestone.id, action)}
                  >
                    {action === "received" ? (
                      <Banknote aria-hidden="true" />
                    ) : (
                      <CircleCheck aria-hidden="true" />
                    )}
                    {action === "received"
                      ? t("markReceived")
                      : t("markReleased")}
                  </Button>
                ) : null}

                {action && !allowed ? (
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Lock aria-hidden="true" className="size-3.5" />
                    {dealStatus === "cancelled"
                      ? t("actions.cancelled")
                      : dealStatus === "disputed"
                        ? t("actions.disputed")
                        : t("actions.draft")}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      <p className="mt-4 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
        {t("manualPaymentNote")}
      </p>
    </section>
  );
}

function StatusHint({ status }: { status: MilestoneStatus }) {
  const t = useTranslations("AdminDeals.actions");

  if (status === "released") {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-xs text-success">
        <CircleCheck aria-hidden="true" className="size-3.5" />
        {t("released")}
      </p>
    );
  }

  if (status === "disputed") {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-xs text-danger">
        <Lock aria-hidden="true" className="size-3.5" />
        {t("disputedHint")}
      </p>
    );
  }

  return (
    <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
      <Clock aria-hidden="true" className="size-3.5" />
      {status === "funded" ? t("waitingSupplier") : t("waitingBuyer")}
    </p>
  );
}

export { AdminDealPayments };
