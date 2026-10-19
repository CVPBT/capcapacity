import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import ActivateCompany from "@/features/company/components/activate-company";
import DiscoverMatches from "@/features/matching/components/discover-matches";
import { auth } from "@/server/auth";
import { getSession } from "@/server/auth/session";

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function DiscoverPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations("Discover");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-[65ch] flex-col gap-1">
        <p className="label-tech">{t("eyebrow")}</p>
        <h1 className="text-h2">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <Suspense fallback={<DiscoverSkeleton />}>
        <DiscoverContent locale={locale} />
      </Suspense>
    </div>
  );
}

function DiscoverSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <Skeleton className="h-10 w-full max-w-80" />
      <Skeleton className="h-44 w-full rounded-lg" />
      <Skeleton className="h-44 w-full rounded-lg" />
    </div>
  );
}

async function DiscoverContent({ locale }: { locale: string }) {
  const session = await getSession();

  if (!session) {
    redirect(`/${locale}/sign-in`);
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
