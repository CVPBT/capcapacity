import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

export default async function NeedDetailPage({ params }: Props) {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10">
      <Suspense
        fallback={
          <div className="h-40 animate-pulse rounded-md bg-neutral-100" />
        }
      >
        <NeedContent params={params} />
      </Suspense>
    </main>
  );
}

async function NeedContent({ params }: Props) {
  const { id } = await params;
  const t = await getTranslations("Public");
  const caller = await createCaller();
  const need = await caller.need.byId({ id });

  if (!need) {
    notFound();
  }

  const attributes = (need.attributes ?? {}) as Record<string, unknown>;

  return (
    <>
      <h1 className="text-3xl font-semibold">{need.title}</h1>
      <p className="text-sm text-neutral-500">
        {need.category.name} ·{" "}
        <Link
          href={`/companies/${need.organization.slug}`}
          className="underline"
        >
          {need.organization.name}
        </Link>
      </p>

      {need.description ? (
        <p className="whitespace-pre-line text-neutral-700">
          {need.description}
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
