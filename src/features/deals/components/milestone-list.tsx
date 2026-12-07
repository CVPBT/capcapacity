"use client";

import { CheckCheck, Upload } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { type ActionResult, actionError } from "@/features/deals/errors";
import {
  formatDate,
  formatMoney,
  formatPercent,
} from "@/features/deals/format";
import type {
  DealStatus,
  DealViewerRole,
  Milestone,
  MilestoneStatus,
} from "@/features/deals/types";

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

const ACTIONABLE_DEAL_STATUSES = new Set<DealStatus>([
  "in_progress",
  "delivered",
  "accepted",
]);

type MilestoneAction = "submit" | "accept";

type Props = {
  milestones: Milestone[];
  currency: string;
  viewerRole: DealViewerRole;
  dealStatus: DealStatus;
  onAction: (
    milestoneId: string,
    action: MilestoneAction,
  ) => Promise<ActionResult>;
};

function MilestoneList({
  milestones,
  currency,
  viewerRole,
  dealStatus,
  onAction,
}: Props) {
  const t = useTranslations("Deals.deal.milestones");
  const tDeals = useTranslations("Deals");
  const tStatus = useTranslations("Deals.status.milestone");
  const locale = useLocale();
  const titleId = useId();
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sorted = [...milestones].sort((a, b) => a.sortOrder - b.sortOrder);
  const total = sorted.length;
  const released = sorted.filter(
    (milestone) => milestone.status === "released",
  ).length;
  const totalAmount = sorted.reduce(
    (sum, milestone) => sum + milestone.amount,
    0,
  );
  const progress = total === 0 ? 0 : Math.round((released / total) * 100);
  const dealAllowsActions = ACTIONABLE_DEAL_STATUSES.has(dealStatus);

  async function runAction(milestoneId: string, action: MilestoneAction) {
    const key = `${milestoneId}:${action}`;
    setPendingKey(key);
    setError(null);

    try {
      const result = await onAction(milestoneId, action);

      if (!result.ok) {
        setError(result.message);
      }
    } catch (actionFailure) {
      setError(actionError(actionFailure, tDeals).message);
    } finally {
      setPendingKey(null);
    }
  }

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="flex max-w-[60ch] flex-col gap-1">
          <h2 id={titleId} className="text-h3">
            {t("title")}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("description")}
          </p>
        </div>
        <p className="text-sm font-medium text-foreground tabular-nums">
          {t("count", { count: total })}
        </p>
      </div>

      {error ? (
        <p role="alert" className="mt-4 text-sm text-danger">
          {error}
        </p>
      ) : null}

      <div className="pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{t("progress", { released, total })}</span>
          <span className="tabular-nums">
            {formatPercent(total === 0 ? 0 : released / total, locale)}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={t("progressLabel")}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={released}
          aria-valuetext={t("progress", { released, total })}
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-subtle"
        >
          <div
            className="h-full rounded-full bg-success transition-[width]"
            style={{ width: `${progress}%` }}
          />
        </div>

        <ol className="mt-4 flex flex-col">
          {sorted.map((milestone, index) => {
            const canSubmit =
              dealAllowsActions &&
              viewerRole === "supplier" &&
              milestone.status === "funded";
            const canAccept =
              dealAllowsActions &&
              viewerRole === "buyer" &&
              milestone.status === "submitted";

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
                      {t("due", {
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
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-col sm:items-end">
                  <span className="text-sm font-semibold text-foreground tabular-nums">
                    {formatMoney(milestone.amount, currency, locale)}
                  </span>
                  <Badge variant={MILESTONE_STATUS_VARIANTS[milestone.status]}>
                    {tStatus(milestone.status)}
                  </Badge>

                  {canSubmit ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={pendingKey !== null}
                      onClick={() => void runAction(milestone.id, "submit")}
                    >
                      <Upload aria-hidden="true" />
                      {t("submit")}
                    </Button>
                  ) : null}

                  {canAccept ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={pendingKey !== null}
                      onClick={() => void runAction(milestone.id, "accept")}
                    >
                      <CheckCheck aria-hidden="true" />
                      {t("accept")}
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <p className="mt-4 border-t border-border pt-3 text-sm text-muted-foreground">
        {t("total", {
          amount: formatMoney(totalAmount, currency, locale),
        })}
      </p>

      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {t("paymentNote")}
      </p>
    </section>
  );
}

export { MilestoneList };
