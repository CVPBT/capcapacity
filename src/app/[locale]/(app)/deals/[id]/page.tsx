import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { DealRoom } from "@/features/deals/components/deal-room";
import { getMockDeal } from "@/features/deals/mock-data";
import { Link } from "@/i18n/navigation";
import { noIndexMetadata } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: "Deals.deal" });
  const deal = getMockDeal(id);

  return noIndexMetadata(
    deal ? t("metaTitle", { title: deal.title }) : t("metaTitleFallback"),
  );
}

export default async function DealPage({ params }: Props) {
  const { id } = await params;
  const deal = getMockDeal(id);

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
            href="/introductions"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t("backToIntroductions")}
          </Link>
        }
      />

      <DealRoom key={deal.id} deal={deal} />
    </div>
  );
}
