import { getTranslations } from "next-intl/server";
import ListingForm from "@/features/listings/components/listing-form";
import { createCaller } from "@/server/api/caller";
import { FREE_PLAN_LIMITS } from "@/server/modules/billing/limits";

export default async function NewNeedPage() {
  const t = await getTranslations("Listings");
  const caller = await createCaller();
  const needs = await caller.need.listMine().catch(() => []);
  const used = needs.filter((need) => need.status !== "ARCHIVED").length;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("newNeed")}</h1>
      <ListingForm
        kind="need"
        quota={{ used, limit: FREE_PLAN_LIMITS.listingsPerKind }}
      />
    </div>
  );
}
