"use client";

import { cn } from "cn";
import { Lock, MessageSquareText, Radar } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { IntroList } from "@/features/deals/components/intro-list";
import { type ActionResult, actionError } from "@/features/deals/errors";
import { toIntroduction } from "@/features/deals/presenters";
import type { Introduction, OrganizationSummary } from "@/features/deals/types";
import { Link } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

type Props = {
  initialIntroductions: Introduction[];
  currentOrganization: OrganizationSummary;
};

type Notice = { kind: "success" | "error"; message: string };

const FOLDERS = ["inbox", "outbox", "in_progress"] as const;

type Folder = (typeof FOLDERS)[number];

const folderKey: Record<Folder, "inbox" | "outbox" | "inProgress"> = {
  inbox: "inbox",
  outbox: "outbox",
  in_progress: "inProgress",
};

function IntroductionsView({
  initialIntroductions,
  currentOrganization,
}: Props) {
  const t = useTranslations("Deals.introductions");
  const tDeals = useTranslations("Deals");
  const tFeedback = useTranslations("Feedback");
  const utils = trpc.useUtils();
  const acceptIntroduction = trpc.intro.accept.useMutation();
  const declineIntroductionMutation = trpc.intro.decline.useMutation();
  const [introductions, setIntroductions] = useState(initialIntroductions);
  const [folder, setFolder] = useState<Folder>("inbox");
  const [notice, setNotice] = useState<Notice | null>(null);

  // As pastas são mutuamente exclusivas: uma introdução aceite sai de
  // "recebidas"/"enviadas" e passa para "em progresso".
  const counts: Record<Folder, number> = {
    inbox: introductions.filter(
      (item) => item.direction === "inbox" && item.status !== "accepted",
    ).length,
    outbox: introductions.filter(
      (item) => item.direction === "outbox" && item.status !== "accepted",
    ).length,
    in_progress: introductions.filter((item) => item.status === "accepted")
      .length,
  };

  const visibleIntroductions = introductions.filter((item) =>
    folder === "in_progress"
      ? item.status === "accepted"
      : item.direction === folder && item.status !== "accepted",
  );

  const pendingFeedback = introductions.filter(
    (item) =>
      item.status === "accepted" &&
      item.contactRevealedAt !== null &&
      !item.viewerFeedbackSubmitted,
  );

  function replaceIntroduction(updated: Introduction) {
    setIntroductions((current) =>
      current.map((item) => (item.id === updated.id ? updated : item)),
    );
  }

  async function invalidateManagedDeals() {
    await Promise.all([
      utils.intro.list.invalidate(),
      utils.intro.get.invalidate(),
      utils.match.list.invalidate(),
    ]);
  }

  async function accept(id: string): Promise<ActionResult> {
    setNotice(null);

    try {
      const updated = await acceptIntroduction.mutateAsync({ id });

      replaceIntroduction(toIntroduction(updated));
      await invalidateManagedDeals();
      // A introdução aceite passa a viver em "Em progresso"; muda de pasta
      // para o cartão continuar visível com os contactos revelados.
      setFolder("in_progress");
      setNotice({ kind: "success", message: t("notices.accepted") });

      return { ok: true };
    } catch (error) {
      return actionError(error, tDeals);
    }
  }

  async function decline(id: string): Promise<ActionResult> {
    setNotice(null);

    try {
      const updated = await declineIntroductionMutation.mutateAsync({ id });

      replaceIntroduction(toIntroduction(updated));
      await invalidateManagedDeals();
      setNotice({ kind: "success", message: t("notices.declined") });

      return { ok: true };
    } catch (error) {
      return actionError(error, tDeals);
    }
  }

  function markFeedbackSubmitted(introductionId: string) {
    setIntroductions((current) =>
      current.map((item) =>
        item.id === introductionId
          ? { ...item, viewerFeedbackSubmitted: true }
          : item,
      ),
    );
    setNotice({ kind: "success", message: tFeedback("notices.submitted") });
    void Promise.all([
      utils.feedback.pending.invalidate(),
      utils.feedback.companySummary.invalidate(),
    ]);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <fieldset className="inline-flex w-fit items-center gap-0.5 rounded-md border border-border bg-surface-subtle p-0.5">
          <legend className="sr-only">{t("folderLabel")}</legend>
          {FOLDERS.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={folder === item}
              onClick={() => setFolder(item)}
              className={cn(
                "inline-flex items-center gap-2 rounded-sm px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/35 focus-visible:outline-none",
                folder === item
                  ? "bg-surface text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(folderKey[item])}
              <span
                aria-hidden="true"
                className={cn(
                  "grid min-w-5 place-items-center rounded-full px-1 text-[0.6875rem] font-semibold tabular-nums",
                  folder === item
                    ? "bg-primary text-primary-foreground"
                    : "bg-border text-muted-foreground",
                )}
              >
                {counts[item]}
              </span>
            </button>
          ))}
        </fieldset>

        <Link
          href="/matches"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <Radar aria-hidden="true" className="size-4" />
          {t("findMatches")}
        </Link>
      </div>

      <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        {t("contactRule")}
      </p>

      {notice ? (
        <output
          className={cn(
            "block rounded-md border px-3 py-2 text-sm",
            notice.kind === "success"
              ? "border-success/25 bg-success-subtle text-success"
              : "border-danger/25 bg-danger-subtle text-danger",
          )}
        >
          {notice.message}
        </output>
      ) : null}

      {pendingFeedback.length > 0 ? (
        <section
          aria-label={tFeedback("pending.title")}
          className="flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning-subtle p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <MessageSquareText
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-warning"
            />
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                {tFeedback("pending.title")}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-foreground/80">
                {tFeedback("pending.body", { count: pendingFeedback.length })}
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setFolder("in_progress")}
          >
            {tFeedback("pending.cta")}
          </Button>
        </section>
      ) : null}

      <IntroList
        introductions={visibleIntroductions}
        folder={folder}
        viewerOrganizationId={currentOrganization.id}
        onAccept={accept}
        onDecline={decline}
        onFeedbackSubmitted={markFeedbackSubmitted}
      />
    </div>
  );
}

export { IntroductionsView };
