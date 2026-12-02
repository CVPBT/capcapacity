import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import ListingForm from "@/features/listings/components/listing-form";
import { createCaller } from "@/server/api/caller";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

export default async function EditOfferPage({ params }: Props) {
  const t = await getTranslations("Listings");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("editOffer")} titleAs="h2" />
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-lg" />}>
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
    return <p className="text-sm text-muted-foreground">{t("notFound")}</p>;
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
        availabilityType: offer.availabilityType,
        availableFrom: offer.availableFrom,
        availableUntil: offer.availableUntil,
        leadTimeDays: offer.leadTimeDays,
        availabilityNote: offer.availabilityNote,
      }}
    />
  );
}
