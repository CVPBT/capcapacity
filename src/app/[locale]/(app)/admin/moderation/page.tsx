import { getTranslations } from "next-intl/server";
import ModerationManager from "@/features/admin/components/moderation-manager";
import { requirePlatformAdmin } from "@/server/auth/platform-admin";

type Props = {
  params: Promise<{ locale: string }>;
};

export const instant = false;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({
    locale,
    namespace: "Admin.moderation",
  });

  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

export default async function AdminModerationPage({ params }: Props) {
  const { locale } = await params;
  await requirePlatformAdmin(locale);

  return <ModerationManager />;
}
