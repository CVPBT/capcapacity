"use client";

import { Clock3, Inbox, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/ui/empty-state";
import { IntroCard } from "@/features/deals/components/intro-card";
import type { ActionResult } from "@/features/deals/errors";
import type { Introduction } from "@/features/deals/types";

export type IntroductionFolder = "inbox" | "outbox" | "in_progress";

type Props = {
  introductions: Introduction[];
  folder: IntroductionFolder;
  viewerOrganizationId: string;
  onAccept: (id: string) => Promise<ActionResult>;
  onDecline: (id: string) => Promise<ActionResult>;
  onFeedbackSubmitted: (introductionId: string) => void;
};

const emptyCopy = {
  inbox: {
    icon: Inbox,
    title: "emptyInboxTitle",
    description: "emptyInboxBody",
    label: "inbox",
  },
  outbox: {
    icon: Send,
    title: "emptyOutboxTitle",
    description: "emptyOutboxBody",
    label: "outbox",
  },
  in_progress: {
    icon: Clock3,
    title: "emptyInProgressTitle",
    description: "emptyInProgressBody",
    label: "inProgress",
  },
} as const;

function IntroList({
  introductions,
  folder,
  viewerOrganizationId,
  onAccept,
  onDecline,
  onFeedbackSubmitted,
}: Props) {
  const t = useTranslations("Deals.introductions");
  const copy = emptyCopy[folder];
  const sorted = [...introductions].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  if (sorted.length === 0) {
    const EmptyIcon = copy.icon;

    return (
      <EmptyState
        icon={EmptyIcon}
        title={t(copy.title)}
        description={t(copy.description)}
      />
    );
  }

  return (
    <ul aria-label={t(copy.label)} className="flex flex-col gap-4">
      {sorted.map((introduction) => (
        <IntroCard
          key={introduction.id}
          introduction={introduction}
          viewerOrganizationId={viewerOrganizationId}
          onAccept={onAccept}
          onDecline={onDecline}
          onFeedbackSubmitted={onFeedbackSubmitted}
        />
      ))}
    </ul>
  );
}

export { IntroList };
