import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import ActivateCompany from "@/features/company/components/activate-company";
import { LockedPreview } from "@/features/contracts/components/locked-preview";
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
    return (
      <LockedPreview returnTo="/matches">
        <MatchesSkeleton />
      </LockedPreview>
    );
  }

  return <DiscoverMatches />;
}

function MatchesSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="grid divide-y divide-border rounded-lg border border-border bg-surface shadow-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {["total", "best", "average"].map((key) => (
          <div key={key} className="flex items-center gap-3 p-4">
            <Skeleton className="size-9 rounded-md" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-5 w-12" />
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2 border-b border-border pb-4">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-10 w-full sm:w-80" />
      </div>

      <div className="flex flex-col gap-3">
        {["first", "second", "third"].map((key) => (
          <div
            key={key}
            className="overflow-hidden rounded-lg border border-border bg-surface shadow-xs"
          >
            <div className="flex flex-col gap-4 p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
                <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-4 w-full" />
                </div>
                <Skeleton className="h-16 w-full rounded-md sm:w-40" />
              </div>
              <div className="flex items-center justify-between gap-4 border-t border-border pt-3">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-8 w-36 rounded-sm" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
