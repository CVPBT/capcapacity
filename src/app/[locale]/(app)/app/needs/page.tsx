import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import ArchiveButton from "@/features/listings/components/archive-button";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";

export default async function MyNeedsPage() {
  const t = await getTranslations("Listings");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("myNeeds")}</h1>
        <Link href="/app/needs/new" className="text-sm underline">
          {t("newNeed")}
        </Link>
      </div>

      <Suspense
        fallback={
          <div className="h-24 animate-pulse rounded-md bg-neutral-100" />
        }
      >
        <NeedsList />
      </Suspense>
    </div>
  );
}

async function NeedsList() {
  const t = await getTranslations("Listings");
  const caller = await createCaller();
  const needs = await caller.need.listMine().catch(() => []);

  if (needs.length === 0) {
    return <p className="text-sm text-neutral-600">{t("empty")}</p>;
  }

  return (
    <ul className="flex flex-col gap-2">
      {needs.map((need) => (
        <li
          key={need.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3"
        >
          <div>
            <span className="font-medium">{need.title}</span>
            <p className="text-sm text-neutral-500">
              {need.category.name} ·{" "}
              <span className="text-xs">{need.status}</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/app/needs/${need.id}/edit`}
              className="text-sm underline"
            >
              {t("edit")}
            </Link>
            <ArchiveButton kind="need" id={need.id} />
          </div>
        </li>
      ))}
    </ul>
  );
}
