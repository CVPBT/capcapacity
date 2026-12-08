import { TRPCError } from "@trpc/server";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { DealRoom } from "@/features/deals/components/deal-room";
import { toDealDetail } from "@/features/deals/presenters";
import { buildDealTerms } from "@/features/deals/server-terms";
import { Link } from "@/i18n/navigation";
import { noIndexMetadata } from "@/lib/seo";
import { createCaller } from "@/server/api/caller";
import { requireSession } from "@/server/auth/session";
import { isManagedDealsEnabled } from "@/server/modules/deals/config";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

export const instant = false;

type Caller = Awaited<ReturnType<typeof createCaller>>;

async function loadDeal(caller: Caller, id: string) {
  try {
    return await caller.deal.get({ id });
  } catch (error) {
    // Deals de outras organizações, deals inexistentes e sessões sem
    // organização ativa respondem sempre 404 para não revelar existência.
    if (
      error instanceof TRPCError &&
      (error.code === "NOT_FOUND" ||
        error.code === "FORBIDDEN" ||
        error.code === "UNAUTHORIZED")
    ) {
      notFound();
    }

    throw error;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Deals.deal" });

  return noIndexMetadata(t("metaTitleFallback"));
}

export default async function DealPage({ params }: Props) {
  const { locale, id } = await params;
  const session = await requireSession(locale);

  if (!isManagedDealsEnabled()) {
    notFound();
  }

  if (!session.session.activeOrganizationId) {
    notFound();
  }

  const caller = await createCaller();

  let dealDto: Awaited<ReturnType<typeof caller.deal.get>>;
  let terms: Awaited<ReturnType<typeof caller.intro.terms>>;

  try {
    [dealDto, terms] = await Promise.all([
      loadDeal(caller, id),
      caller.intro.terms(),
    ]);
  } catch (error) {
    if (
      error instanceof TRPCError &&
      (error.code === "NOT_FOUND" ||
        error.code === "FORBIDDEN" ||
        error.code === "UNAUTHORIZED")
    ) {
      notFound();
    }

    throw error;
  }

  const dealTerms = buildDealTerms(terms.version);
  const deal = toDealDetail(dealDto, dealTerms.policy);

  if (!deal) {
    notFound();
  }

  const t = await getTranslations("Deals.deal");

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={deal.title}
        description={t("intro")}
        className="gap-y-5 pb-6"
        actions={
          <Link
            href="/company/introductions"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t("backToIntroductions")}
          </Link>
        }
      />

      <DealRoom key={deal.id} initialDeal={deal} terms={dealTerms} />
    </div>
  );
}
