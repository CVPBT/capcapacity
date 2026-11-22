import { getTranslations } from "next-intl/server";
import { LegalDocument } from "@/features/legal/components/legal-document";
import { termsSections } from "@/features/legal/sections";

type Props = {
  params: Promise<{ locale: string }>;
};

// Alias em inglês de `/legal/termos` (o App Router não localiza segmentos sem
// `pathnames`; manter os dois caminhos evita 404 em links externos).
export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({
    locale,
    namespace: "Legal.terms",
  });

  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default function TermsAliasPage() {
  return <LegalDocument namespace="Legal.terms" sections={termsSections} />;
}
