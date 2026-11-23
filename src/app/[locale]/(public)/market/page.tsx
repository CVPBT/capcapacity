import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ActivateCompany from "@/features/company/components/activate-company";
import MarketTabs from "@/features/market/components/market-tabs";
import { Link } from "@/i18n/navigation";
import { publicPageMetadata } from "@/lib/seo";
import { auth } from "@/server/auth";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Metadata" });

  return publicPageMetadata({
    locale,
    path: "/market",
    title: t("marketTitle"),
    description: t("marketDescription"),
  });
}

export default async function MarketPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<MarketSkeleton />}>
      <MarketContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function MarketContent({ params, searchParams }: Props) {
  const { locale } = await params;
  const t = await getTranslations("Market");
  const nav = await getTranslations("Nav");
  const session = await auth.api.getSession({ headers: await headers() });
  const isAuthenticated = Boolean(session?.user);
  const requestedTab = await searchParams;
  const tab = Array.isArray(requestedTab.tab)
    ? requestedTab.tab[0]
    : requestedTab.tab;

  // Compatibilidade com o antigo separador “Para ti”: as correspondências
  // passaram para a área autenticada em `/matches`.
  if (tab === "forYou") {
    if (isAuthenticated) {
      redirect(`/${locale}/matches`);
    }

    redirect(`/${locale}/sign-in?next=${encodeURIComponent("/matches")}`);
  }

  if (isAuthenticated && !session?.session.activeOrganizationId) {
    const organizations = await auth.api.listOrganizations({
      headers: await headers(),
    });

    if (!organizations || organizations.length === 0) {
      redirect(`/${locale}/onboarding`);
    }

    return <ActivateCompany organizationId={organizations[0].id} />;
  }

  return (
    <main className="mx-auto w-full max-w-[78rem] px-5 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-col gap-6">
        <PageHeader
          eyebrow={t("eyebrow")}
          title={t("title")}
          description={t("subtitle")}
          actions={
            <>
              {isAuthenticated ? (
                <Link
                  href="/matches"
                  className={buttonVariants({
                    variant: "outline",
                    size: "sm",
                  })}
                >
                  {nav("matches")}
                </Link>
              ) : null}
              <Link
                href={isAuthenticated ? "/company/publish" : "/sign-up"}
                className={buttonVariants({ size: "sm" })}
              >
                {isAuthenticated ? t("publishCta") : t("publishCtaGuest")}
              </Link>
            </>
          }
        />

        <MarketTabs />
      </div>
    </main>
  );
}

function MarketSkeleton() {
  return (
    <main
      className="mx-auto w-full max-w-[78rem] px-5 py-8 sm:px-8 sm:py-10"
      aria-hidden="true"
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-10 w-80" />
        <div className="grid gap-3 sm:grid-cols-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    </main>
  );
}
