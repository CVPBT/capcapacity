import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache, Suspense } from "react";
import { LockedPreview } from "@/features/contracts/components/locked-preview";
import ListingDetail, {
  type ListingDetailData,
} from "@/features/listings/components/listing-detail";
import { ListingDetailSkeleton } from "@/features/listings/components/listing-detail-skeleton";
import { noIndexMetadata } from "@/lib/seo";
import { createCaller } from "@/server/api/caller";
import { requireSession } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import { hasActiveContract } from "@/server/modules/contracts/service";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

const loadOffer = cache(async (id: string) => {
  const caller = await createCaller();
  return caller.offer.byId({ id });
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return noIndexMetadata(t("privateListingTitle"));
}

export default function OfferDetailPage({ params }: Props) {
  return (
    <Suspense fallback={<ListingDetailSkeleton />}>
      <OfferContent params={params} />
    </Suspense>
  );
}

async function OfferContent({ params }: Props) {
  const { locale, id } = await params;
  const session = await requireSession(locale, `/offers/${id}`);
  const organizationId = session.session.activeOrganizationId;
  const hasContract = organizationId
    ? await hasActiveContract(getPrisma(), organizationId)
    : false;

  if (!hasContract) {
    // Sem contrato não há dados reais do anúncio: o gate explica o bloqueio e
    // a pré-visualização mostra apenas a forma do conteúdo a desbloquear.
    return (
      <LockedPreview returnTo={`/offers/${id}`}>
        <ListingDetailSkeleton />
      </LockedPreview>
    );
  }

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
    .flatMap((item) =>
      item.organization.identified
        ? [
            {
              id: item.id,
              title: item.title,
              category: { name: item.category.name },
              organization: {
                name: item.organization.name,
                slug: item.organization.slug,
              },
            },
          ]
        : [],
    );

  return (
    <ListingDetail
      kind="offer"
      listing={offer as unknown as ListingDetailData}
      similar={similar}
      locale={locale}
    />
  );
}
