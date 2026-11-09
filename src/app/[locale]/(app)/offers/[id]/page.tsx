import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import ListingDetail, {
  type ListingDetailData,
} from "@/features/listings/components/listing-detail";
import { createCaller } from "@/server/api/caller";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

export default async function OfferDetailPage({ params }: Props) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <OfferContent params={params} />
    </Suspense>
  );
}

async function OfferContent({ params }: Props) {
  const { locale, id } = await params;
  const caller = await createCaller();
  const offer = await caller.offer.byId({ id });

  if (!offer) {
    notFound();
  }

  const related = await caller.offer.listPublic({
    categoryId: offer.categoryId,
    limit: 4,
  });

  const similar = related.items
    .filter((item) => item.id !== offer.id)
    .slice(0, 3)
    .map((item) => ({
      id: item.id,
      title: item.title,
      category: { name: item.category.name },
      organization: {
        name: item.organization.name,
        slug: item.organization.slug,
      },
    }));

  return (
    <ListingDetail
      kind="offer"
      listing={offer as unknown as ListingDetailData}
      similar={similar}
      locale={locale}
    />
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-4 w-24" />
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-12 w-2/3" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}
