import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import ActivateCompany from "@/features/company/components/activate-company";
import DiscoverMatches from "@/features/matching/components/discover-matches";
import { auth } from "@/server/auth";

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function MatchesPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations("Discover");

  return (
    <div className="flex flex-col gap-6">
      <header className="flex max-w-[65ch] flex-col gap-1">
        <p className="label-tech">{t("eyebrow")}</p>
        <h1 className="text-h2">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </header>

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
      redirect(`/${locale}/onboarding`);
    }

    return <ActivateCompany organizationId={organizations[0].id} />;
  }

  return <DiscoverMatches />;
}

function MatchesSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
      <Skeleton className="h-10 w-80 max-w-full" />
      <Skeleton className="h-40 w-full rounded-lg" />
      <Skeleton className="h-40 w-full rounded-lg" />
    </div>
  );
}
