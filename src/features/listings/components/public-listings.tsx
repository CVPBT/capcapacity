"use client";

import { ArrowUpRight, PackageOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/select";
import { ListingSkeleton } from "@/features/listings/components/listing-skeleton";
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

  const activeQuery = kind === "offer" ? offerQuery : needQuery;
  const data = activeQuery.data;
  const isLoading = activeQuery.isLoading;
  const isError = activeQuery.isError;
  const basePath = kind === "offer" ? "/offers" : "/needs";
  const actionLabel = kind === "offer" ? t("viewOffer") : t("viewNeed");

  return (
    <div className="flex flex-col gap-8" aria-busy={isLoading}>
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex w-full max-w-[16rem] flex-col gap-2">
          <label htmlFor="filterCategory" className="label-tech">
            {t("filterCategory")}
          </label>
          <Select
            id="filterCategory"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">{t("allCategories")}</option>
            {categories?.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </div>

        <p className="text-sm text-muted-foreground" aria-live="polite">
          {isLoading
            ? t("loading")
            : data
              ? t("results", { count: data.items.length })
              : null}
        </p>
      </div>

      {isError ? (
        <Alert
          variant="danger"
          title={t("errorTitle")}
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => void activeQuery.refetch()}
            >
              {t("retry")}
            </Button>
          }
        >
          {t("errorBody")}
        </Alert>
      ) : null}

      {isLoading ? <ListingSkeleton count={4} /> : null}

      {!isLoading && !isError && data && data.items.length === 0 ? (
        <EmptyState
          icon={PackageOpen}
          title={t("emptyTitle")}
          description={categoryId ? t("emptyFilteredBody") : t("emptyBody")}
          action={
            categoryId ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCategoryId("")}
              >
                {t("clearFilter")}
              </Button>
            ) : null
          }
        />
      ) : null}

      {data && data.items.length > 0 ? (
        <ul className="flex flex-col">
          {data.items.map((item) => {
            const href = `${basePath}/${item.id}`;

            return (
              <li
                key={item.id}
                className="border-b border-border"
              >
                <div className="grid gap-4 py-5 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-8">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <Badge variant="outline">{item.category.name}</Badge>
                      <Link
                        href={`/companies/${item.organization.slug}`}
                        className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                      >
                        {item.organization.name}
                      </Link>
                    </div>

                    <h2 className="mt-2 text-h3">
                      <Link href={href} className="hover:text-primary">
                        {item.title}
                      </Link>
                    </h2>

                    {item.description ? (
                      <p className="mt-1.5 line-clamp-2 max-w-[70ch] text-sm leading-relaxed text-muted-foreground">
                        {item.description}
                      </p>
                    ) : null}
                  </div>

                  <Link
                    href={href}
                    aria-label={`${actionLabel}: ${item.title}`}
                    className="inline-flex w-fit items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
                  >
                    {actionLabel}
                    <ArrowUpRight aria-hidden="true" className="size-4" />
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
