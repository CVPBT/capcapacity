import { getTranslations } from "next-intl/server";
import { CategoryDetail } from "@/features/admin/components/category-detail";
import { requirePlatformAdmin } from "@/server/auth/platform-admin";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

export const instant = false;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({
    locale,
    namespace: "Admin.categories",
  });

  return {
    title: t("detailMetaTitle"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminCategoryDetailPage({ params }: Props) {
  const { locale, id } = await params;
  await requirePlatformAdmin(locale);

  return <CategoryDetail categoryId={id} />;
}
