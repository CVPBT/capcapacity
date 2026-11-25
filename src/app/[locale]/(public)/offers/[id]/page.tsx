import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache, Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import ListingDetail, {
  type ListingDetailData,
} from "@/features/listings/components/listing-detail";
import {
  noIndexMetadata,
  publicPageMetadata,
  truncateDescription,
} from "@/lib/seo";
import { createCaller } from "@/server/api/caller";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

const loadOffer = cache(async (id: string) => {
  const caller = await createCaller();
  return caller.offer.byId({ id });
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  const offer = await loadOffer(id);

  if (!offer) {
    return noIndexMetadata(t("offerNotFound"));
  }

  const description = truncateDescription(
    offer.description,
    t("marketDescription"),
  );

  return publicPageMetadata({
    locale,
    path: `/offers/${offer.id}`,
    title: offer.title,
    description,
    type: "article",
  });
}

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
  const offer = await loadOffer(id);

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
    <main className="mx-auto w-full max-w-[78rem] px-5 py-8 sm:px-8 sm:py-12">
      <ListingDetail
        kind="offer"
        listing={offer as unknown as ListingDetailData}
        similar={similar}
        locale={locale}
      />
    </main>
  );
}

function DetailSkeleton() {
  return (
    <main
      className="mx-auto w-full max-w-[78rem] px-5 py-8 sm:px-8 sm:py-12"
      aria-hidden="true"
    >
      <div className="flex flex-col gap-4">
        <Skeleton className="h-4 w-24" />
        <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="flex flex-col gap-4">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-12 w-2/3" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-56 w-full" />
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    </main>
  );
}
