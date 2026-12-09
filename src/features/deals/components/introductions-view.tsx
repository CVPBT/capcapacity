"use client";

import { Tabs } from "@base-ui/react/tabs";
import { cn } from "cn";
import { Archive, Clock3, Inbox, Send } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { IntroList } from "@/features/deals/components/intro-list";
import { type ActionResult, actionError } from "@/features/deals/errors";
import { toIntroduction } from "@/features/deals/presenters";
import type {
  Introduction,
  IntroductionReport,
  OrganizationSummary,
} from "@/features/deals/types";
import { trpc } from "@/lib/trpc/react";

type Props = {
  initialIntroductions: Introduction[];
  currentOrganization: OrganizationSummary;
  canWrite: boolean;
  initialFolder?: string | null;
};

type Notice = { kind: "success" | "error"; message: string };

const FOLDERS = ["inbox", "outbox", "in_progress", "closed"] as const;

type Folder = (typeof FOLDERS)[number];

const folderKey: Record<
  Folder,
  "folderInbox" | "folderOutbox" | "folderInProgress" | "folderClosed"
> = {
  inbox: "folderInbox",
  outbox: "folderOutbox",
  in_progress: "folderInProgress",
  closed: "folderClosed",
};

const folderIcon: Record<Folder, typeof Inbox> = {
  inbox: Inbox,
  outbox: Send,
  in_progress: Clock3,
  closed: Archive,
};

function parseFolder(value: string | null | undefined): Folder | null {
  return value && FOLDERS.includes(value as Folder) ? (value as Folder) : null;
}

function isClosed(introduction: Introduction): boolean {
  return (
    introduction.status === "declined" ||
    introduction.status === "expired" ||
    introduction.status === "cancelled" ||
    Boolean(introduction.report)
  );
}

function isActiveContact(introduction: Introduction): boolean {
  return introduction.status === "accepted" && !introduction.report;
}

function inFolder(introduction: Introduction, folder: Folder): boolean {
  switch (folder) {
    case "inbox":
      return (
        introduction.direction === "inbox" &&
        introduction.status === "requested"
      );
    case "outbox":
      return (
        introduction.direction === "outbox" &&
        introduction.status === "requested"
      );
    case "in_progress":
      return isActiveContact(introduction);
    case "closed":
      return isClosed(introduction);
  }
}

function IntroductionsView({
  initialIntroductions,
  currentOrganization,
  canWrite,
  initialFolder,
}: Props) {
  const t = useTranslations("Deals.introductions");
  const tDeals = useTranslations("Deals");
  const tFeedback = useTranslations("Feedback");
  const tReview = useTranslations("Commissions.review");
  const utils = trpc.useUtils();
  const acceptIntroduction = trpc.intro.accept.useMutation();
  const declineIntroductionMutation = trpc.intro.decline.useMutation();
  const cancelIntroductionMutation = trpc.intro.cancel.useMutation();
  const [introductions, setIntroductions] = useState(initialIntroductions);
  const [folder, setFolder] = useState<Folder>(() => {
    const requested = parseFolder(initialFolder);

    if (requested) {
      return requested;
    }

    if (initialIntroductions.some((item) => inFolder(item, "inbox"))) {
      return "inbox";
    }

    if (initialIntroductions.some((item) => inFolder(item, "in_progress"))) {
      return "in_progress";
    }

    if (initialIntroductions.some((item) => inFolder(item, "closed"))) {
      return "closed";
    }

    return "inbox";
  });
  const [notice, setNotice] = useState<Notice | null>(null);

  const counts: Record<Folder, number> = {
    inbox: introductions.filter((item) => inFolder(item, "inbox")).length,
    outbox: introductions.filter((item) => inFolder(item, "outbox")).length,
    in_progress: introductions.filter((item) => inFolder(item, "in_progress"))
      .length,
    closed: introductions.filter((item) => inFolder(item, "closed")).length,
  };

  const visibleIntroductions = introductions.filter((item) =>
    inFolder(item, folder),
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
      // A introdução aceite passa a viver em "Em contacto"; muda de pasta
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
      setFolder("closed");
      setNotice({ kind: "success", message: t("notices.declined") });

      return { ok: true };
    } catch (error) {
      return actionError(error, tDeals);
    }
  }

  async function cancel(id: string): Promise<ActionResult> {
    setNotice(null);

    try {
      const updated = await cancelIntroductionMutation.mutateAsync({ id });

      replaceIntroduction(toIntroduction(updated));
      await invalidateManagedDeals();
      setFolder("closed");
      setNotice({ kind: "success", message: t("notices.cancelled") });

      return { ok: true };
    } catch (error) {
      return actionError(error, tDeals);
    }
  }

  function updateReport(introductionId: string, report: IntroductionReport) {
    setIntroductions((current) =>
      current.map((item) =>
        item.id === introductionId ? { ...item, report } : item,
      ),
    );
    setFolder("closed");
    setNotice({
      kind: "success",
      message: tReview(`notices.${report.status}`),
    });
    void Promise.all([
      utils.intro.list.invalidate(),
      utils.intro.get.invalidate(),
      utils.feedback.pending.invalidate(),
    ]);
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
      utils.feedback.pendingCount.invalidate(),
      utils.feedback.companySummary.invalidate(),
    ]);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="overflow-hidden rounded-lg border border-border border-t-2 border-t-primary bg-surface shadow-xs">
        <Tabs.Root
          value={folder}
          onValueChange={(value) => setFolder(value as Folder)}
        >
          <Tabs.List
            aria-label={t("folderLabel")}
            className="grid grid-cols-2 sm:grid-cols-4"
          >
            {FOLDERS.map((item) => {
              const Icon = folderIcon[item];

              return (
                <Tabs.Tab
                  key={item}
                  value={item}
                  className="group relative flex min-h-12 w-full min-w-0 items-center justify-center gap-2 px-3 text-sm font-medium text-muted-foreground transition-colors after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:origin-center after:scale-x-0 after:bg-primary after:transition-transform after:content-[''] hover:text-foreground data-[active]:text-foreground data-[active]:after:scale-x-100"
                >
                  <Icon
                    aria-hidden="true"
                    className="size-4 shrink-0"
                    strokeWidth={1.75}
                  />
                  <span className="truncate">{t(folderKey[item])}</span>
                  <span className="grid min-w-5 place-items-center rounded-full bg-surface-subtle px-1 text-[0.6875rem] font-semibold text-muted-foreground tabular-nums transition-colors group-data-[active]:bg-primary group-data-[active]:text-primary-foreground">
                    {counts[item]}
                  </span>
                </Tabs.Tab>
              );
            })}
          </Tabs.List>
        </Tabs.Root>
      </div>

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

      <IntroList
        introductions={visibleIntroductions}
        folder={folder}
        viewerOrganizationId={currentOrganization.id}
        canWrite={canWrite}
        onAccept={accept}
        onDecline={decline}
        onCancel={cancel}
        onFeedbackSubmitted={markFeedbackSubmitted}
        onReportUpdated={updateReport}
      />
    </div>
  );
}

export { IntroductionsView };
