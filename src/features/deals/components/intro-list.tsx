"use client";

import { Archive, Clock3, Inbox, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/ui/empty-state";
import { IntroCard } from "@/features/deals/components/intro-card";
import type { ActionResult } from "@/features/deals/errors";
import type { Introduction, IntroductionReport } from "@/features/deals/types";

export type IntroductionFolder = "inbox" | "outbox" | "in_progress" | "closed";

type Props = {
  introductions: Introduction[];
  folder: IntroductionFolder;
  viewerOrganizationId: string;
  canWrite: boolean;
  onAccept: (id: string) => Promise<ActionResult>;
  onDecline: (id: string) => Promise<ActionResult>;
  onCancel: (id: string) => Promise<ActionResult>;
  onFeedbackSubmitted: (introductionId: string) => void;
  onReportUpdated: (introductionId: string, report: IntroductionReport) => void;
};

const emptyCopy = {
  inbox: {
    icon: Inbox,
    title: "emptyInboxTitle",
    description: "emptyInboxBody",
    label: "folderInbox",
  },
  outbox: {
    icon: Send,
    title: "emptyOutboxTitle",
    description: "emptyOutboxBody",
    label: "folderOutbox",
  },
  in_progress: {
    icon: Clock3,
    title: "emptyInProgressTitle",
    description: "emptyInProgressBody",
    label: "folderInProgress",
  },
  closed: {
    icon: Archive,
    title: "emptyClosedTitle",
    description: "emptyClosedBody",
    label: "folderClosed",
  },
} as const;

function IntroList({
  introductions,
  folder,
  viewerOrganizationId,
  canWrite,
  onAccept,
  onDecline,
  onCancel,
  onFeedbackSubmitted,
  onReportUpdated,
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
          canWrite={canWrite}
          onAccept={onAccept}
          onDecline={onDecline}
          onCancel={onCancel}
          onFeedbackSubmitted={onFeedbackSubmitted}
          onReportUpdated={onReportUpdated}
        />
      ))}
    </ul>
  );
}

export { IntroList };
