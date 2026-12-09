"use client";

import { Save } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { buildCategoryPayload } from "@/features/admin/category-draft";
import { getAdminErrorMessage } from "@/features/admin/errors";
import { normalizeCategorySlug } from "@/lib/category-naming";
import { trpc } from "@/lib/trpc/react";
import type { AdminCategory } from "./category-types";

export function CategoryDetailsForm({
  category,
  onDone,
  onCancel,
  onBusyChange,
}: {
  category: AdminCategory;
  onDone: () => void;
  onCancel: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const t = useTranslations("Admin.categories");
  const errorT = useTranslations("Admin");
  const utils = trpc.useUtils();
  const uid = useId();
  const [name, setName] = useState(category.name);
  const [slug, setSlug] = useState(category.slug);
  const [description, setDescription] = useState(category.description ?? "");
  const [showErrors, setShowErrors] = useState(false);

  const update = trpc.admin.categories.update.useMutation({
    onSuccess: async () => {
      await utils.admin.categories.list.invalidate();
      onDone();
    },
  });

  useEffect(() => {
    onBusyChange?.(update.isPending);

    return () => onBusyChange?.(false);
  }, [update.isPending, onBusyChange]);

  const finalSlug = normalizeCategorySlug(slug);
  const nameInvalid = showErrors && name.trim().length < 2;
  const slugInvalid = showErrors && finalSlug === "";

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (update.isPending) return;

    setShowErrors(true);

    if (name.trim().length < 2 || finalSlug === "") {
      return;
    }

    update.mutate({
      ...buildCategoryPayload({ name, slug, description }),
      categoryId: category.id,
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${uid}-categoryName`}>{t("fields.name")}</Label>
          <Input
            id={`${uid}-categoryName`}
            data-dialog-autofocus
            value={name}
            maxLength={120}
            disabled={update.isPending}
            aria-required="true"
            aria-invalid={nameInvalid ? true : undefined}
            aria-describedby={
              nameInvalid ? `${uid}-categoryName-error` : undefined
            }
            onChange={(event) => setName(event.target.value)}
          />
          {nameInvalid ? (
            <p
              id={`${uid}-categoryName-error`}
              className="text-xs text-danger"
              role="alert"
            >
              {t("validation.nameTooShort")}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${uid}-categorySlug`}>{t("fields.slug")}</Label>
          <Input
            id={`${uid}-categorySlug`}
            value={slug}
            maxLength={120}
            disabled={update.isPending}
            aria-required="true"
            aria-invalid={slugInvalid ? true : undefined}
            aria-describedby={
              slugInvalid
                ? `${uid}-categorySlug-hint ${uid}-categorySlug-error`
                : `${uid}-categorySlug-hint`
            }
            onChange={(event) => setSlug(event.target.value)}
            onBlur={() => setSlug(normalizeCategorySlug(slug))}
          />
          <p
            id={`${uid}-categorySlug-hint`}
            className="text-xs text-muted-foreground"
          >
            {t("fields.slugHint")}{" "}
            <span>
              {t("fields.slugFinal")}:{" "}
              <code className="rounded-sm bg-surface-subtle px-1 py-0.5">
                {finalSlug || "—"}
              </code>
            </span>
          </p>
          {slugInvalid ? (
            <p
              id={`${uid}-categorySlug-error`}
              className="text-xs text-danger"
              role="alert"
            >
              {t("validation.slugRequired")}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${uid}-categoryDescription`}>
          {t("fields.description")}
        </Label>
        <Textarea
          id={`${uid}-categoryDescription`}
          value={description}
          maxLength={1000}
          disabled={update.isPending}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>

      {update.error ? (
        <Alert variant="danger" title={errorT("errors.title")}>
          <p>{getAdminErrorMessage(errorT, update.error)}</p>
        </Alert>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={update.isPending}>
          <Save aria-hidden="true" className="size-4" />
          {update.isPending ? t("saving") : t("save")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={update.isPending}
          onClick={onCancel}
        >
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
