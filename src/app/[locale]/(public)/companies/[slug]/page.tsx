import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";

type Props = {
  params: Promise<{ locale: string; slug: string }>;
};

export default async function CompanyPage({ params }: Props) {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10">
      <Suspense
        fallback={
          <div className="h-40 animate-pulse rounded-md bg-neutral-100" />
        }
      >
        <CompanyContent params={params} />
      </Suspense>
    </main>
  );
}

async function CompanyContent({ params }: Props) {
  const { slug } = await params;
  const t = await getTranslations("Public");
  const caller = await createCaller();
  const company = await caller.company.bySlug({ slug });

  if (!company) {
    notFound();
  }

  return (
    <>
      <h1 className="text-3xl font-semibold">{company.name}</h1>

      {company.profile?.description ? (
        <p className="whitespace-pre-line text-neutral-700">
          {company.profile.description}
        </p>
      ) : null}

      <dl className="flex flex-wrap gap-4 text-sm text-neutral-600">
        {company.profile?.website ? (
          <div>
            <dt className="text-neutral-500">{t("website")}</dt>
            <dd>{company.profile.website}</dd>
          </div>
        ) : null}
        {company.profile?.location ? (
          <div>
            <dt className="text-neutral-500">{t("location")}</dt>
            <dd>{company.profile.location}</dd>
          </div>
        ) : null}
      </dl>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-neutral-500">
          {t("activeOffers")}
        </h2>
        {company.offers.length === 0 ? (
          <p className="text-sm text-neutral-600">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {company.offers.map((offer) => (
              <li key={offer.id}>
                <Link href={`/offers/${offer.id}`} className="underline">
                  {offer.title}
                </Link>{" "}
                <span className="text-neutral-400">
                  ({offer.category.name})
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-neutral-500">
          {t("activeNeeds")}
        </h2>
        {company.needs.length === 0 ? (
          <p className="text-sm text-neutral-600">{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {company.needs.map((need) => (
              <li key={need.id}>
                <Link href={`/needs/${need.id}`} className="underline">
                  {need.title}
                </Link>{" "}
                <span className="text-neutral-400">({need.category.name})</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
