import { getTranslations } from "next-intl/server";
import { LegalDocument } from "@/features/legal/components/legal-document";
import { privacySections } from "@/features/legal/sections";

type Props = {
  params: Promise<{ locale: string }>;
};

// Alias em inglês de `/legal/privacidade`.
export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({
    locale,
    namespace: "Legal.privacy",
  });

  return { title: t("metaTitle"), description: t("metaDescription") };
}

export default function PrivacyAliasPage() {
  return <LegalDocument namespace="Legal.privacy" sections={privacySections} />;
}
