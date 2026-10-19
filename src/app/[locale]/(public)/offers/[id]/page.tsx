import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

export default async function OfferDetailPage({ params }: Props) {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10">
      <Suspense
        fallback={
          <div className="h-40 animate-pulse rounded-md bg-neutral-100" />
        }
      >
        <OfferContent params={params} />
      </Suspense>
    </main>
  );
}

async function OfferContent({ params }: Props) {
  const { id } = await params;
  const t = await getTranslations("Public");
  const caller = await createCaller();
  const offer = await caller.offer.byId({ id });

  if (!offer) {
    notFound();
  }

  const attributes = (offer.attributes ?? {}) as Record<string, unknown>;

  return (
    <>
      <h1 className="text-3xl font-semibold">{offer.title}</h1>
      <p className="text-sm text-neutral-500">
        {offer.category.name} ·{" "}
        <Link
          href={`/companies/${offer.organization.slug}`}
          className="underline"
        >
          {offer.organization.name}
        </Link>
      </p>

      {offer.description ? (
        <p className="whitespace-pre-line text-neutral-700">
          {offer.description}
        </p>
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-neutral-500">
          {t("attributes")}
        </h2>
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {Object.entries(attributes).map(([key, value]) => (
            <div key={key} className="rounded-md border p-3 text-sm">
              <dt className="text-neutral-500">{key}</dt>
              <dd className="font-medium">
                {Array.isArray(value) ? value.join(", ") : String(value)}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
