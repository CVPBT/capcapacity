import { getTranslations } from "next-intl/server";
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
      <h1 className="text-2xl font-semibold">{t("newOffer")}</h1>
      <ListingForm
        kind="offer"
        quota={{ used, limit: FREE_PLAN_LIMITS.listingsPerKind }}
      />
    </div>
  );
}
