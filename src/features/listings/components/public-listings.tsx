"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

export default function PublicListings({ kind }: { kind: "offer" | "need" }) {
  const t = useTranslations("Public");
  const [categoryId, setCategoryId] = useState("");

  const { data: categories } = trpc.category.list.useQuery();

  const offerQuery = trpc.offer.listPublic.useQuery(
    { categoryId: categoryId || undefined, limit: 20 },
    { enabled: kind === "offer" },
  );
  const needQuery = trpc.need.listPublic.useQuery(
    { categoryId: categoryId || undefined, limit: 20 },
    { enabled: kind === "need" },
  );

  const data = kind === "offer" ? offerQuery.data : needQuery.data;
  const isLoading =
    kind === "offer" ? offerQuery.isLoading : needQuery.isLoading;
  const basePath = kind === "offer" ? "/offers" : "/needs";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <label
          htmlFor="filterCategory"
          className="text-sm font-medium text-neutral-500"
        >
          {t("filterCategory")}
        </label>
        <select
          id="filterCategory"
          className="h-9 max-w-xs rounded-md border border-neutral-300 bg-white px-2"
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
        >
          <option value="">{t("allCategories")}</option>
          {categories?.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="h-24 animate-pulse rounded-md bg-neutral-100" />
      ) : null}

      {!isLoading && data && data.items.length === 0 ? (
        <p className="text-sm text-neutral-600">{t("empty")}</p>
      ) : null}

      <ul className="flex flex-col gap-3">
        {data?.items.map((item) => (
          <li key={item.id} className="rounded-md border p-4">
            <Link
              href={`${basePath}/${item.id}`}
              className="font-medium hover:underline"
            >
              {item.title}
            </Link>
            <p className="text-sm text-neutral-500">
              {item.category.name} ·{" "}
              <Link
                href={`/companies/${item.organization.slug}`}
                className="underline"
              >
                {item.organization.name}
              </Link>
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
