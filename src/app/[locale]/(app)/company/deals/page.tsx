import { TRPCError } from "@trpc/server";
import { Radar } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import ActivateCompany from "@/features/company/components/activate-company";
import { ContractGate } from "@/features/contracts/components/contract-gate";
import { IntroductionsView } from "@/features/deals/components/introductions-view";
import {
  toIntroduction,
  toOrganizationSummary,
} from "@/features/deals/presenters";
import { Link } from "@/i18n/navigation";
import { noIndexMetadata } from "@/lib/seo";
import { createCaller } from "@/server/api/caller";
import { auth } from "@/server/auth";
import { redirectWithoutOrganization } from "@/server/auth/redirects";
import { requireSession } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import { hasActiveContract } from "@/server/modules/contracts/service";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const instant = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({
    locale,
    namespace: "Deals.introductions",
  });

  return noIndexMetadata(t("metaTitle"));
}

export default async function CompanyDealsPage({
  params,
  searchParams,
}: Props) {
  const { locale } = await params;
  const requestedFolder = (await searchParams).folder;
  const initialFolder = Array.isArray(requestedFolder)
    ? requestedFolder[0]
    : requestedFolder;
  const t = await getTranslations("Deals.introductions");
  const session = await requireSession(locale);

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
      <div className="flex flex-col gap-8">
        <PageHeader
          title={t("title")}
          titleAs="h2"
          className="gap-y-5 pb-6"
        />

        <ContractGate returnTo="/company/deals" />
      </div>
    );
  }

  const caller = await createCaller();

  let profile: Awaited<ReturnType<typeof caller.organization.profile>>;
  let introductions: Awaited<ReturnType<typeof caller.intro.list>>;

  try {
    [profile, introductions] = await Promise.all([
      caller.organization.profile(),
      caller.intro.list({ direction: "all" }),
    ]);
  } catch (error) {
    // A sessão pode perder a organização ativa entre o render e o caller.
    // Redireciona para o admin ou onboarding em vez de rebentar a página.
    if (
      error instanceof TRPCError &&
      (error.code === "FORBIDDEN" || error.code === "UNAUTHORIZED")
    ) {
      redirectWithoutOrganization(locale, session.user.email);
    }

    throw error;
  }

  const canWrite = ["owner", "admin", "member"].includes(profile.role);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={t("title")}
        titleAs="h2"
        className="gap-y-5 pb-6"
        actions={
          <Link
            href="/matches"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Radar aria-hidden="true" className="size-4" />
            {t("findMatches")}
          </Link>
        }
      />

      <IntroductionsView
        initialIntroductions={introductions.map(toIntroduction)}
        currentOrganization={toOrganizationSummary(
          {
            id: profile.organizationId,
            name: profile.name,
            slug: profile.slug,
          },
          profile.profile?.city ?? null,
          profile.profile?.region ?? null,
        )}
        canWrite={canWrite}
        initialFolder={initialFolder}
      />
    </div>
  );
}
