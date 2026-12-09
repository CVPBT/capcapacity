import { ArrowLeft, SearchX } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { cache, Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ContractGate } from "@/features/contracts/components/contract-gate";
import MatchDetail from "@/features/matching/components/match-detail";
import { Link } from "@/i18n/navigation";
import { noIndexMetadata } from "@/lib/seo";
import { createCaller } from "@/server/api/caller";
import { requireSession } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import { hasActiveContract } from "@/server/modules/contracts/service";

type Props = {
  params: Promise<{ locale: string; offerId: string; needId: string }>;
};

const loadMatch = cache(async (offerId: string, needId: string) => {
  const caller = await createCaller();
  return caller.match.byPair({ offerId, needId });
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return noIndexMetadata(t("privateMatchTitle"));
}

export default function MatchDetailPage({ params }: Props) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <MatchContent params={params} />
    </Suspense>
  );
}

async function MatchContent({ params }: Props) {
  const { locale, offerId, needId } = await params;
  const returnTo = `/matches/${offerId}/${needId}`;
  const session = await requireSession(locale, returnTo);
  const organizationId = session.session.activeOrganizationId;
  const hasContract = organizationId
    ? await hasActiveContract(getPrisma(), organizationId)
    : false;

  if (!hasContract) {
    return <ContractGate returnTo={returnTo} />;
  }

  const match = await loadMatch(offerId, needId);
  const t = await getTranslations("Discover.detail");

  if (!match) {
    return (
      <div className="flex flex-col gap-6">
        <Link
          href="/matches"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t("back")}
        </Link>

        <EmptyState
          icon={SearchX}
          title={t("unavailableTitle")}
          description={t("unavailableBody")}
          action={
            <Link
              href="/matches"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {t("backToMatches")}
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/matches"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t("back")}
      </Link>

      <PageHeader
        eyebrow={t("eyebrow")}
        title={match.counterpart.title}
        description={t("subtitle")}
      />

      <MatchDetail match={match} />
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <Skeleton className="h-4 w-40" />
      <div className="flex flex-col gap-2 border-b border-border pb-5">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
      <Skeleton className="h-32 w-full rounded-lg" />
      <div className="flex flex-col gap-4 rounded-lg border border-border p-5 sm:p-6">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-4 w-48" />
      </div>
      <div className="flex flex-col gap-3">
        <Skeleton className="h-7 w-64" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-72 w-full rounded-lg" />
      </div>
    </div>
  );
}
