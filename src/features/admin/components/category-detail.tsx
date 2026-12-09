"use client";

import { ArrowLeft, FolderOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  collectGroupSuggestions,
  normalizeDataType,
  sortAttributes,
} from "@/features/admin/category-draft";
import { getAdminErrorMessage } from "@/features/admin/errors";
import { Link, useRouter } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";
import { AdminDialog } from "./admin-dialog";
import { AttributeDetails } from "./attribute-details";
import { AttributeForm } from "./attribute-form";
import { CategoryDetailsForm } from "./category-details-form";
import type { AdminAttributeDefinition } from "./category-types";

export function CategoryDetail({ categoryId }: { categoryId: string }) {
  const t = useTranslations("Admin.categories");
  const errorT = useTranslations("Admin");
  const router = useRouter();
  const utils = trpc.useUtils();
  const list = trpc.admin.categories.list.useQuery();
  const [editingDetails, setEditingDetails] = useState(false);
  const [addingAttribute, setAddingAttribute] = useState(false);
  const [editingAttributeId, setEditingAttributeId] = useState<string | null>(
    null,
  );
  const [dialogBusy, setDialogBusy] = useState(false);

  const removeCategory = trpc.admin.categories.remove.useMutation({
    onSuccess: async () => {
      await utils.admin.categories.list.invalidate();
      router.push("/admin/categories");
    },
  });
  const removeAttribute = trpc.admin.categories.removeAttribute.useMutation({
    onSuccess: async () => {
      await utils.admin.categories.list.invalidate();
    },
  });

  const category = list.data?.find((item) => item.id === categoryId);
  const groupSuggestions = collectGroupSuggestions(
    list.data?.flatMap((item) => item.attributeDefinitions) ?? [],
  );

  function forceCloseDialog() {
    setEditingDetails(false);
    setAddingAttribute(false);
    setEditingAttributeId(null);
    setDialogBusy(false);
  }

  function closeDialog() {
    if (dialogBusy) return;

    forceCloseDialog();
  }

  function openDetails() {
    setDialogBusy(false);
    setAddingAttribute(false);
    setEditingAttributeId(null);
    setEditingDetails(true);
  }

  function openNewAttribute() {
    setDialogBusy(false);
    setEditingDetails(false);
    setEditingAttributeId(null);
    setAddingAttribute(true);
  }

  function openAttribute(attributeId: string) {
    setDialogBusy(false);
    setEditingDetails(false);
    setAddingAttribute(false);
    setEditingAttributeId(attributeId);
  }

  function confirmDeleteCategory() {
    if (!category) return;

    if (window.confirm(t("confirmDeleteCategory"))) {
      removeCategory.mutate({ categoryId: category.id });
    }
  }

  function confirmDeleteAttribute(attribute: AdminAttributeDefinition) {
    if (!category) return;

    if (window.confirm(t("confirmDeleteAttribute"))) {
      removeAttribute.mutate({
        categoryId: category.id,
        attributeId: attribute.id,
      });
    }
  }

  if (list.isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (list.isError) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink label={t("backToCategories")} />
        <Alert variant="danger" title={t("loadError")}>
          <p>{t("loadErrorBody")}</p>
        </Alert>
      </div>
    );
  }

  if (!category) {
    return (
      <div className="flex flex-col gap-4">
        <BackLink label={t("backToCategories")} />
        <EmptyState
          icon={FolderOpen}
          title={t("categoryNotFound")}
          description={t("categoryNotFoundBody")}
          action={
            <Link
              href="/admin/categories"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ArrowLeft aria-hidden="true" className="size-3.5" />
              {t("backToCategories")}
            </Link>
          }
        />
      </div>
    );
  }

  const usage = category._count.offers + category._count.needs;
  const attributes = sortAttributes(category.attributeDefinitions);
  const editingAttribute = editingAttributeId
    ? category.attributeDefinitions.find(
        (attribute) => attribute.id === editingAttributeId,
      )
    : undefined;

  return (
    <div className="flex flex-col gap-6">
      <BackLink label={t("backToCategories")} />

      <header className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 max-w-[75ch] flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-h2">{category.name}</h2>
            <Badge variant={usage === 0 ? "success" : "neutral"}>
              {t("usage", {
                offers: category._count.offers,
                needs: category._count.needs,
              })}
            </Badge>
            <Badge variant="outline">
              {t("attributeCount", {
                count: category.attributeDefinitions.length,
              })}
            </Badge>
          </div>
          <p className="font-mono text-xs text-muted-foreground">
            {category.slug}
          </p>
          {category.description ? (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {category.description}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openDetails}
          >
            <Pencil aria-hidden="true" className="size-4" />
            {t("editDetails")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={usage > 0 || removeCategory.isPending}
            title={usage > 0 ? t("deleteBlocked") : t("confirmDeleteCategory")}
            onClick={confirmDeleteCategory}
          >
            <Trash2 aria-hidden="true" className="size-4" />
            {removeCategory.isPending ? t("deleting") : t("delete")}
          </Button>
        </div>
      </header>

      {usage > 0 ? (
        <p className="text-xs text-muted-foreground">{t("deleteBlocked")}</p>
      ) : null}

      {removeCategory.error ? (
        <Alert variant="danger" title={errorT("errors.title")}>
          <p>{getAdminErrorMessage(errorT, removeCategory.error)}</p>
        </Alert>
      ) : null}

      {removeAttribute.error ? (
        <Alert variant="danger" title={errorT("errors.title")}>
          <p>{getAdminErrorMessage(errorT, removeAttribute.error)}</p>
        </Alert>
      ) : null}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h3 className="text-h3">{t("attributesTitle")}</h3>
            <p className="max-w-[70ch] text-sm text-muted-foreground">
              {t("attributeSummary")}
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={openNewAttribute}
          >
            <Plus aria-hidden="true" className="size-4" />
            {t("addAttribute")}
          </Button>
        </div>

        {attributes.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border-strong bg-surface p-6">
            <p className="text-sm text-muted-foreground">
              {t("attributeEmpty")}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {attributes.map((attribute) => (
              <li key={attribute.id} className="flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground">
                        {attribute.name}
                      </span>
                      <code className="rounded-sm bg-surface-subtle px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                        {attribute.key}
                      </code>
                      <Badge variant="outline">
                        {t(
                          `dataTypes.${normalizeDataType(attribute.dataType)}`,
                        )}
                      </Badge>
                      {attribute.unit ? (
                        <span className="text-xs text-muted-foreground">
                          {attribute.unit}
                        </span>
                      ) : null}
                      {attribute.isRequired ? (
                        <Badge variant="warning">{t("required")}</Badge>
                      ) : null}
                      {attribute.isFilterable ? (
                        <Badge variant="success">{t("filterable")}</Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {t("attributeFields.sortOrder")}: {attribute.sortOrder}
                      {attribute.group ? ` · ${attribute.group}` : null}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => openAttribute(attribute.id)}
                    >
                      {t("editAttribute")}
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      disabled={removeAttribute.isPending}
                      onClick={() => confirmDeleteAttribute(attribute)}
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                      {removeAttribute.isPending &&
                      removeAttribute.variables?.attributeId === attribute.id
                        ? t("deleting")
                        : t("deleteAttribute")}
                    </Button>
                  </div>
                </div>

                <AttributeDetails
                  attribute={attribute}
                  siblings={category.attributeDefinitions}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      {editingDetails ? (
        <AdminDialog
          open={editingDetails}
          onClose={closeDialog}
          title={t("editTitle")}
          description={t("editDetailsHint")}
          size="lg"
          busy={dialogBusy}
        >
          <CategoryDetailsForm
            category={category}
            onDone={forceCloseDialog}
            onCancel={closeDialog}
            onBusyChange={setDialogBusy}
          />
        </AdminDialog>
      ) : null}

      {addingAttribute ? (
        <AdminDialog
          open={addingAttribute}
          onClose={closeDialog}
          title={t("attributeEditorNew")}
          description={t("attributeEditorHint")}
          size="xl"
          busy={dialogBusy}
        >
          <AttributeForm
            categoryId={category.id}
            attributes={category.attributeDefinitions}
            groupSuggestions={groupSuggestions}
            onDone={forceCloseDialog}
            onCancel={closeDialog}
            onBusyChange={setDialogBusy}
          />
        </AdminDialog>
      ) : null}

      {editingAttribute ? (
        <AdminDialog
          open={editingAttribute !== undefined}
          onClose={closeDialog}
          title={t("attributeEditorEdit")}
          description={t("attributeEditorHint")}
          size="xl"
          busy={dialogBusy}
        >
          <AttributeForm
            categoryId={category.id}
            attributes={category.attributeDefinitions}
            attribute={editingAttribute}
            groupSuggestions={groupSuggestions}
            onDone={forceCloseDialog}
            onCancel={closeDialog}
            onBusyChange={setDialogBusy}
          />
        </AdminDialog>
      ) : null}
    </div>
  );
}

function BackLink({ label }: { label: string }) {
  return (
    <Link
      href="/admin/categories"
      className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/35"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      {label}
    </Link>
  );
}
