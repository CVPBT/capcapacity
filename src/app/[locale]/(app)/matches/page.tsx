import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import ActivateCompany from "@/features/company/components/activate-company";
import { ContractGate } from "@/features/contracts/components/contract-gate";
import DiscoverMatches from "@/features/matching/components/discover-matches";
import { auth } from "@/server/auth";
import { redirectWithoutOrganization } from "@/server/auth/redirects";
import { getPrisma } from "@/server/db/client";
import { hasActiveContract } from "@/server/modules/contracts/service";

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function MatchesPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations("Discover");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} />

      <Suspense fallback={<MatchesSkeleton />}>
        <MatchesContent locale={locale} />
      </Suspense>
    </div>
  );
}

async function MatchesContent({ locale }: { locale: string }) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    redirect(`/${locale}/sign-in?next=${encodeURIComponent("/matches")}`);
  }

  if (!session.session.activeOrganizationId) {
    const organizations = await auth.api.listOrganizations({
      headers: await headers(),
    });

    if (!organizations || organizations.length === 0) {
      redirectWithoutOrganization(locale, session.user.email);
    }

    return <ActivateCompany organizationId={organizations[0].id} />;
  }

  const hasContract = await hasActiveContract(
    getPrisma(),
    session.session.activeOrganizationId,
  );

  if (!hasContract) {
    return <ContractGate returnTo="/matches" />;
  }

  return <DiscoverMatches />;
}

function MatchesSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-16" />
        </div>
        <div className="flex gap-8">
          <Skeleton className="h-10 w-20" />
          <Skeleton className="h-10 w-20" />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-10 w-full sm:w-80" />
      </div>
      <div className="border-t border-border">
        <div className="flex flex-col gap-3 border-b border-border py-6">
          <Skeleton className="h-3 w-56" />
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
          </div>
        </div>
        <div className="flex flex-col gap-3 py-6">
          <Skeleton className="h-3 w-56" />
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      </div>
    </div>
  );
}
