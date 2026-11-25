import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import ListingForm from "@/features/listings/components/listing-form";
import { createCaller } from "@/server/api/caller";
import { FREE_PLAN_LIMITS } from "@/server/modules/billing/limits";

// A quota da empresa é lida no servidor; a página não é estática.
export const instant = false;

export default async function NewOfferPage() {
  const t = await getTranslations("Listings");
  const caller = await createCaller();
  const offers = await caller.offer.listMine().catch(() => []);
  const used = offers.filter((offer) => offer.status !== "ARCHIVED").length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={t("offers")} title={t("newOffer")} titleAs="h2" />
      <ListingForm
        kind="offer"
        quota={{ used, limit: FREE_PLAN_LIMITS.listingsPerKind }}
      />
    </div>
  );
}
