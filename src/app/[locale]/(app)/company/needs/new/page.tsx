import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import ListingForm from "@/features/listings/components/listing-form";
import { createCaller } from "@/server/api/caller";
import { FREE_PLAN_LIMITS } from "@/server/modules/billing/limits";

// A quota da empresa é lida no servidor; a página não é estática.
export const instant = false;

export default async function NewNeedPage() {
  const t = await getTranslations("Listings");
  const caller = await createCaller();
  const needs = await caller.need.listMine().catch(() => []);
  const used = needs.filter((need) => need.status !== "ARCHIVED").length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={t("needs")} title={t("newNeed")} titleAs="h2" />
      <ListingForm
        kind="need"
        quota={{ used, limit: FREE_PLAN_LIMITS.listingsPerKind }}
      />
    </div>
  );
}
