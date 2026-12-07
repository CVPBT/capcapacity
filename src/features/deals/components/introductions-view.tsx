"use client";

import { cn } from "cn";
import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { IntroList } from "@/features/deals/components/intro-list";
import { IntroRequestDialog } from "@/features/deals/components/intro-request-dialog";
import type {
  CommissionPolicy,
  Introduction,
  IntroductionDirection,
  IntroRequestTarget,
  OrganizationSummary,
  UserSummary,
} from "@/features/deals/types";

type Props = {
  initialIntroductions: Introduction[];
  currentOrganization: OrganizationSummary;
  currentUser: UserSummary;
  requestTarget: IntroRequestTarget;
  commissionPolicy: CommissionPolicy;
};

const DIRECTIONS: IntroductionDirection[] = ["inbox", "outbox"];

function IntroductionsView({
  initialIntroductions,
  currentOrganization,
  currentUser,
  requestTarget,
  commissionPolicy,
}: Props) {
  const t = useTranslations("Deals.introductions");
  const [introductions, setIntroductions] = useState(initialIntroductions);
  const [direction, setDirection] = useState<IntroductionDirection>("inbox");
  const [notice, setNotice] = useState<string | null>(null);

  const counts: Record<IntroductionDirection, number> = {
    inbox: introductions.filter((item) => item.direction === "inbox").length,
    outbox: introductions.filter((item) => item.direction === "outbox").length,
  };

  function acceptIntroduction(id: string) {
    const now = new Date().toISOString();

    setIntroductions((current) =>
      current.map((item) => {
        if (item.id !== id || item.status !== "requested") {
          return item;
        }

        const next: Introduction = {
          ...item,
          status: "accepted",
          updatedAt: now,
        };

        if (item.fromOrganization.id === currentOrganization.id) {
          next.fromTermsAcceptedAt = now;
        } else {
          next.toTermsAcceptedAt = now;
        }

        if (next.fromTermsAcceptedAt && next.toTermsAcceptedAt) {
          next.contactRevealedAt = now;
        }

        return next;
      }),
    );
    setNotice(t("notices.accepted"));
  }

  function declineIntroduction(id: string) {
    const now = new Date().toISOString();

    setIntroductions((current) =>
      current.map((item) =>
        item.id === id && item.status === "requested"
          ? { ...item, status: "declined", updatedAt: now }
          : item,
      ),
    );
    setNotice(t("notices.declined"));
  }

  function requestIntroduction(message: string) {
    const now = new Date();
    const iso = now.toISOString();
    const introduction: Introduction = {
      id: `intro-local-${now.getTime()}`,
      offerId:
        requestTarget.listing.kind === "offer"
          ? requestTarget.listing.id
          : null,
      needId:
        requestTarget.listing.kind === "need" ? requestTarget.listing.id : null,
      listing: requestTarget.listing,
      fromOrganization: currentOrganization,
      toOrganization: requestTarget.organization,
      requestedBy: currentUser,
      message,
      status: "requested",
      fromTermsAcceptedAt: iso,
      toTermsAcceptedAt: null,
      contactRevealedAt: null,
      contact: requestTarget.contact,
      expiresAt: new Date(
        now.getTime() + 14 * 24 * 60 * 60 * 1000,
      ).toISOString(),
      createdAt: iso,
      updatedAt: iso,
      direction: "outbox",
      dealId: null,
    };

    setIntroductions((current) => [introduction, ...current]);
    setDirection("outbox");
    setNotice(t("notices.requested"));
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <fieldset className="inline-flex w-fit items-center gap-0.5 rounded-md border border-border bg-surface-subtle p-0.5">
          <legend className="sr-only">{t("folderLabel")}</legend>
          {DIRECTIONS.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={direction === item}
              onClick={() => setDirection(item)}
              className={cn(
                "inline-flex items-center gap-2 rounded-sm px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/35 focus-visible:outline-none",
                direction === item
                  ? "bg-surface text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t(item)}
              <span
                aria-hidden="true"
                className={cn(
                  "grid min-w-5 place-items-center rounded-full px-1 text-[0.6875rem] font-semibold tabular-nums",
                  direction === item
                    ? "bg-primary text-primary-foreground"
                    : "bg-border text-muted-foreground",
                )}
              >
                {counts[item]}
              </span>
            </button>
          ))}
        </fieldset>

        <IntroRequestDialog
          target={requestTarget}
          policy={commissionPolicy}
          onConfirm={requestIntroduction}
        />
      </div>

      <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <Lock aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        {t("contactRule")}
      </p>

      {notice ? (
        <output className="block rounded-md border border-success/25 bg-success-subtle px-3 py-2 text-sm text-success">
          {notice}
        </output>
      ) : null}

      <IntroList
        introductions={introductions.filter(
          (item) => item.direction === direction,
        )}
        direction={direction}
        viewerOrganizationId={currentOrganization.id}
        onAccept={acceptIntroduction}
        onDecline={declineIntroduction}
      />
    </div>
  );
}

export { IntroductionsView };
