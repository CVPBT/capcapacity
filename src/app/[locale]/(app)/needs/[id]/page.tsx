import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache, Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import ListingDetail, {
  type ListingDetailData,
} from "@/features/listings/components/listing-detail";
import LockedListingDetail from "@/features/listings/components/locked-listing-detail";
import { noIndexMetadata } from "@/lib/seo";
import { createCaller } from "@/server/api/caller";
import { requireSession } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import { hasActiveContract } from "@/server/modules/contracts/service";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

const loadNeed = cache(async (id: string) => {
  const caller = await createCaller();
  return caller.need.byId({ id });
});

const loadPublicNeed = cache(async (id: string) => {
  const caller = await createCaller();
  return caller.need.publicById({ id });
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return noIndexMetadata(t("privateListingTitle"));
}

export default function NeedDetailPage({ params }: Props) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <NeedContent params={params} />
    </Suspense>
  );
}

async function NeedContent({ params }: Props) {
  const { locale, id } = await params;
  const session = await requireSession(locale, `/needs/${id}`);
  const organizationId = session.session.activeOrganizationId;
  const hasContract = organizationId
    ? await hasActiveContract(getPrisma(), organizationId)
    : false;

  if (!hasContract) {
    const need = await loadPublicNeed(id);

    if (!need) {
      notFound();
    }

    return <LockedListingDetail kind="need" listing={need} locale={locale} />;
  }

  const caller = await createCaller();
  const need = await loadNeed(id);

  if (!need) {
    notFound();
  }

  const related = await caller.need.listPublic({
    categoryId: need.categoryId,
    limit: 4,
  });

  const similar = related.items
    .filter((item) => item.id !== need.id)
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
      kind="need"
      listing={need as unknown as ListingDetailData}
      similar={similar}
      locale={locale}
    />
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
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
  );
}
