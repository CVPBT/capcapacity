"use client";

import { Plus, Search, Settings2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useDeferredValue, useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { collectGroupSuggestions } from "@/features/admin/category-draft";
import { getAdminErrorMessage } from "@/features/admin/errors";
import { Link, useRouter } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";
import { AdminDialog } from "./admin-dialog";
import { CategoryBuilder } from "./category-builder";
import type { AdminCategory } from "./category-types";

export function CategoryList() {
  const t = useTranslations("Admin.categories");
  const errorT = useTranslations("Admin");
  const router = useRouter();
  const utils = trpc.useUtils();
  const searchId = useId();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());
  const [creating, setCreating] = useState(false);
  const [dialogBusy, setDialogBusy] = useState(false);
  const list = trpc.admin.categories.list.useQuery();

  const remove = trpc.admin.categories.remove.useMutation({
    onSuccess: async () => {
      await utils.admin.categories.list.invalidate();
    },
  });

  const groupSuggestions = collectGroupSuggestions(
    list.data?.flatMap((category) => category.attributeDefinitions) ?? [],
  );
  const filteredCategories = list.data?.filter((category) => {
    if (!deferredQuery) return true;

    const haystack = [
      category.name,
      category.slug,
      category.description ?? "",
      ...category.attributeDefinitions.flatMap((attribute) => [
        attribute.name,
        attribute.key,
        attribute.group ?? "",
      ]),
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(deferredQuery);
  });

  function openBuilder() {
    setDialogBusy(false);
    setCreating(true);
  }

  function closeBuilder() {
    if (dialogBusy) return;

    setCreating(false);
    setDialogBusy(false);
  }

  function handleCreated(categoryId: string) {
    setCreating(false);
    setDialogBusy(false);
    router.push(`/admin/categories/${categoryId}`);
  }

  function handleDelete(category: AdminCategory) {
    if (window.confirm(t("confirmDeleteCategory"))) {
      remove.mutate({ categoryId: category.id });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex max-w-[65ch] flex-col gap-1">
          <h2 className="text-h2">{t("title")}</h2>
        </div>
        <Button type="button" onClick={openBuilder}>
          <Plus aria-hidden="true" className="size-4" />
          {t("createTitle")}
        </Button>
      </div>

      {remove.error ? (
        <Alert variant="danger" title={errorT("errors.title")}>
          <p>{getAdminErrorMessage(errorT, remove.error)}</p>
        </Alert>
      ) : null}

      {list.isLoading ? (
        <div className="grid gap-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : null}

      {list.isError ? (
        <Alert variant="danger" title={t("loadError")}>
          <p>{t("loadErrorBody")}</p>
        </Alert>
      ) : null}

      {list.data && list.data.length > 0 ? (
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex w-full max-w-md flex-col gap-2">
            <Label htmlFor={searchId}>{t("search")}</Label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id={searchId}
                className="pl-9"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("searchPlaceholder")}
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {t("searchCount", {
              count: filteredCategories?.length ?? 0,
            })}
          </p>
        </div>
      ) : null}

      {list.data?.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-strong bg-surface p-6">
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : null}

      {list.data && list.data.length > 0 && filteredCategories?.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-strong bg-surface p-6">
          <p className="text-sm text-muted-foreground">
            {t("noSearchResults")}
          </p>
        </div>
      ) : null}

      {filteredCategories && filteredCategories.length > 0 ? (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {filteredCategories.map((category) => {
            const usage = category._count.offers + category._count.needs;
            const attributeCount = category.attributeDefinitions.length;

            return (
              <li
                key={category.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:p-5"
              >
                <div className="flex min-w-0 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Link
                      href={`/admin/categories/${category.id}`}
                      className="font-heading text-base leading-snug font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/35"
                    >
                      {category.name}
                    </Link>
                    <code className="rounded-sm bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                      {category.slug}
                    </code>
                  </div>
                  {category.description ? (
                    <p className="line-clamp-2 max-w-[75ch] text-sm leading-relaxed text-muted-foreground">
                      {category.description}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={usage === 0 ? "success" : "neutral"}>
                      {t("usage", {
                        offers: category._count.offers,
                        needs: category._count.needs,
                      })}
                    </Badge>
                    <Badge variant="outline">
                      {t("attributeCount", { count: attributeCount })}
                    </Badge>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link
                    href={`/admin/categories/${category.id}`}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    <Settings2 aria-hidden="true" className="size-4" />
                    {t("manageCategory")}
                  </Link>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={usage > 0 || remove.isPending}
                    title={
                      usage > 0
                        ? t("deleteBlocked")
                        : t("confirmDeleteCategory")
                    }
                    onClick={() => handleDelete(category)}
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                    {remove.isPending &&
                    remove.variables?.categoryId === category.id
                      ? t("deleting")
                      : t("delete")}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {creating ? (
        <AdminDialog
          open={creating}
          onClose={closeBuilder}
          title={t("builderTitle")}
          description={t("builderSubtitle")}
          size="xl"
          busy={dialogBusy}
        >
          <CategoryBuilder
            groupSuggestions={groupSuggestions}
            onCreated={handleCreated}
            onClose={closeBuilder}
            onBusyChange={setDialogBusy}
          />
        </AdminDialog>
      ) : null}
    </div>
  );
}
