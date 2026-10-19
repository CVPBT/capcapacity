import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import ListingForm from "@/features/listings/components/listing-form";
import { createCaller } from "@/server/api/caller";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

export default async function EditOfferPage({ params }: Props) {
  const t = await getTranslations("Listings");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("editOffer")}</h1>
      <Suspense
        fallback={
          <div className="h-40 animate-pulse rounded-md bg-neutral-100" />
        }
      >
        <EditContent params={params} />
      </Suspense>
    </div>
  );
}

async function EditContent({ params }: Props) {
  const { id } = await params;
  const t = await getTranslations("Listings");
  const caller = await createCaller();
  const offer = await caller.offer.byIdMine({ offerId: id }).catch(() => null);

  if (!offer) {
    return <p className="text-sm text-neutral-600">{t("notFound")}</p>;
  }

  return (
    <ListingForm
      kind="offer"
      initial={{
        id: offer.id,
        categoryId: offer.categoryId,
        title: offer.title,
        description: offer.description,
        status: offer.status,
        attributes: offer.attributes,
      }}
    />
  );
}
