"use client";

import { Inbox, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/ui/empty-state";
import { IntroCard } from "@/features/deals/components/intro-card";
import type { ActionResult } from "@/features/deals/errors";
import type {
  DealTerms,
  Introduction,
  IntroductionDirection,
} from "@/features/deals/types";

type Props = {
  introductions: Introduction[];
  direction: IntroductionDirection;
  viewerOrganizationId: string;
  terms: DealTerms;
  onAccept: (id: string) => Promise<ActionResult>;
  onDecline: (id: string) => Promise<ActionResult>;
};

function IntroList({
  introductions,
  direction,
  viewerOrganizationId,
  terms,
  onAccept,
  onDecline,
}: Props) {
  const t = useTranslations("Deals.introductions");
  const sorted = [...introductions].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  if (sorted.length === 0) {
    return (
      <EmptyState
        icon={direction === "inbox" ? Inbox : Send}
        title={t(
          direction === "inbox" ? "emptyInboxTitle" : "emptyOutboxTitle",
        )}
        description={t(
          direction === "inbox" ? "emptyInboxBody" : "emptyOutboxBody",
        )}
      />
    );
  }

  return (
    <ul
      aria-label={t(direction === "inbox" ? "inbox" : "outbox")}
      className="flex flex-col gap-4"
    >
      {sorted.map((introduction) => (
        <IntroCard
          key={introduction.id}
          introduction={introduction}
          viewerOrganizationId={viewerOrganizationId}
          terms={terms}
          onAccept={onAccept}
          onDecline={onDecline}
        />
      ))}
    </ul>
  );
}

export { IntroList };
