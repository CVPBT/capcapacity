import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ManagedDealsTermsPage } from "@/features/deals/terms/managed-deals-terms-page";
import { noIndexMetadata } from "@/lib/seo";
import { MANAGED_DEALS_TERMS_VERSION } from "@/server/modules/deals/terms";

type Props = {
  params: Promise<{ locale: string }>;
};

// Área autenticada: a página não é indexada e depende da sessão do layout.
export const instant = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({
    locale,
    namespace: "ManagedDealsTerms.meta",
  });

  return {
    ...noIndexMetadata(t("title")),
    description: t("description"),
  };
}

export default async function ManagedDealsLegalPage({ params }: Props) {
  const { locale } = await params;

  return (
    <ManagedDealsTermsPage
      locale={locale}
      version={MANAGED_DEALS_TERMS_VERSION}
    />
  );
}
