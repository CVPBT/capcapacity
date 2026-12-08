import { TRPCError } from "@trpc/server";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import ActivateCompany from "@/features/company/components/activate-company";
import { IntroductionsView } from "@/features/deals/components/introductions-view";
import {
  toIntroduction,
  toOrganizationSummary,
} from "@/features/deals/presenters";
import { buildDealTerms } from "@/features/deals/server-terms";
import { noIndexMetadata } from "@/lib/seo";
import { createCaller } from "@/server/api/caller";
import { auth } from "@/server/auth";
import { requireSession } from "@/server/auth/session";
import { isManagedDealsEnabled } from "@/server/modules/deals/config";

type Props = {
  params: Promise<{ locale: string }>;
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

export default async function CompanyIntroductionsPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations("Deals.introductions");
  const session = await requireSession(locale);

  // A flag é lida apenas no servidor. Desligada, o fluxo não é exposto.
  if (!isManagedDealsEnabled()) {
    notFound();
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

  const caller = await createCaller();

  let profile: Awaited<ReturnType<typeof caller.organization.profile>>;
  let introductions: Awaited<ReturnType<typeof caller.intro.list>>;
  let terms: Awaited<ReturnType<typeof caller.intro.terms>>;

  try {
    [profile, introductions, terms] = await Promise.all([
      caller.organization.profile(),
      caller.intro.list({ direction: "all" }),
      caller.intro.terms(),
    ]);
  } catch (error) {
    // A sessão pode perder a organização ativa entre o render e o caller.
    // Redireciona para o onboarding em vez de rebentar a página.
    if (
      error instanceof TRPCError &&
      (error.code === "FORBIDDEN" || error.code === "UNAUTHORIZED")
    ) {
      redirect(`/${locale}/onboarding`);
    }

    throw error;
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        description={t("subtitle")}
        titleAs="h2"
        className="gap-y-5 pb-6"
      />

      <IntroductionsView
        initialIntroductions={introductions.map(toIntroduction)}
        currentOrganization={toOrganizationSummary(
          {
            id: profile.organizationId,
            name: profile.name,
            slug: profile.slug,
          },
          profile.profile?.location ?? null,
        )}
        terms={buildDealTerms(terms.version)}
      />
    </div>
  );
}
