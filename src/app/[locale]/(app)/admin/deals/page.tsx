import { TRPCError } from "@trpc/server";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AdminDealList } from "@/features/admin/deals/components/admin-deal-list";
import { toAdminDealSummary } from "@/features/admin/deals/presenters";
import { createCaller } from "@/server/api/caller";
import { requirePlatformAdmin } from "@/server/auth/platform-admin";

type Props = {
  params: Promise<{ locale: string }>;
};

export const instant = false;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "AdminDeals" });

  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

export default async function AdminDealsPage({ params }: Props) {
  const { locale } = await params;
  await requirePlatformAdmin(locale);
  const t = await getTranslations("AdminDeals");
  const caller = await createCaller();

  let deals: Awaited<ReturnType<typeof caller.admin.deals.list>>;

  try {
    deals = await caller.admin.deals.list({ limit: 100 });
  } catch (error) {
    if (
      error instanceof TRPCError &&
      (error.code === "FORBIDDEN" || error.code === "UNAUTHORIZED")
    ) {
      notFound();
    }

    throw error;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-[65ch] flex-col gap-1">
        <h2 className="text-h2">{t("title")}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t("subtitle")}
        </p>
      </div>

      <AdminDealList deals={deals.map(toAdminDealSummary)} />
    </div>
  );
}
