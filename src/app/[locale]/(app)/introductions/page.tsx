import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { IntroductionsView } from "@/features/deals/components/introductions-view";
import {
  MOCK_COMMISSION_POLICY,
  MOCK_CURRENT_ORGANIZATION,
  MOCK_CURRENT_USER,
  MOCK_INTRO_REQUEST_TARGET,
  MOCK_INTRODUCTIONS,
} from "@/features/deals/mock-data";
import { noIndexMetadata } from "@/lib/seo";

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({
    locale,
    namespace: "Deals.introductions",
  });

  return noIndexMetadata(t("metaTitle"));
}

export default async function IntroductionsPage() {
  const t = await getTranslations("Deals.introductions");

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        description={t("subtitle")}
        className="gap-y-5 pb-6"
      />

      <IntroductionsView
        initialIntroductions={MOCK_INTRODUCTIONS}
        currentOrganization={MOCK_CURRENT_ORGANIZATION}
        currentUser={MOCK_CURRENT_USER}
        requestTarget={MOCK_INTRO_REQUEST_TARGET}
        commissionPolicy={MOCK_COMMISSION_POLICY}
      />
    </div>
  );
}
