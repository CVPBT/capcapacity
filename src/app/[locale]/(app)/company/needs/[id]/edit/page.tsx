import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import ListingForm from "@/features/listings/components/listing-form";
import { createCaller } from "@/server/api/caller";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

export default async function EditNeedPage({ params }: Props) {
  const t = await getTranslations("Listings");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("editNeed")} titleAs="h2" />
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
  const need = await caller.need.byIdMine({ needId: id }).catch(() => null);

  if (!need) {
    return <p className="text-sm text-muted-foreground">{t("notFound")}</p>;
  }

  return (
    <ListingForm
      kind="need"
      initial={{
        id: need.id,
        categoryId: need.categoryId,
        title: need.title,
        description: need.description,
        status: need.status,
        attributes: need.attributes,
        availabilityType: need.availabilityType,
        availableFrom: need.availableFrom,
        availableUntil: need.availableUntil,
        leadTimeDays: need.leadTimeDays,
        availabilityNote: need.availabilityNote,
      }}
    />
  );
}
