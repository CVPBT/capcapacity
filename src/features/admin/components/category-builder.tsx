"use client";

import { Plus, Save, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  type AttributeDraft,
  attributeReferenceFromDraft,
  buildAttributePayload,
  buildCategoryPayload,
  createAttributeDraft,
  nextAttributeSortOrder,
  validateCategoryDraft,
} from "@/features/admin/category-draft";
import { getAdminErrorMessage } from "@/features/admin/errors";
import {
  normalizeAttributeKey,
  normalizeCategorySlug,
} from "@/lib/category-naming";
import { trpc } from "@/lib/trpc/react";
import { AttributeDefinitionEditor } from "./attribute-definition-editor";

type BuilderFailure =
  | { kind: "category"; message: string }
  | { kind: "attribute"; attributeName: string; message: string };

export function CategoryBuilder({
  groupSuggestions,
  onCreated,
  onClose,
  onBusyChange,
}: {
  groupSuggestions: string[];
  onCreated: (categoryId: string) => void;
  onClose: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const t = useTranslations("Admin.categories");
  const errorT = useTranslations("Admin");
  const utils = trpc.useUtils();
  const uid = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [description, setDescription] = useState("");
  const [attributes, setAttributes] = useState<AttributeDraft[]>([]);
  const [submitAttempt, setSubmitAttempt] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [createdCategoryId, setCreatedCategoryId] = useState<string | null>(
    null,
  );
  const [savedAttributeCount, setSavedAttributeCount] = useState(0);
  const [failure, setFailure] = useState<BuilderFailure | null>(null);

  const createCategory = trpc.admin.categories.create.useMutation();
  const createAttribute = trpc.admin.categories.createAttribute.useMutation();

  const validation = validateCategoryDraft({ name, slug, attributes });
  const finalSlug = normalizeCategorySlug(slug);
  const isLocked = createdCategoryId !== null || isSaving;

  useEffect(() => {
    onBusyChange?.(isSaving);

    return () => onBusyChange?.(false);
  }, [isSaving, onBusyChange]);

  useEffect(() => {
    if (submitAttempt === 0) return;

    wrapperRef.current
      ?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?.focus();
  }, [submitAttempt]);

  function getErrorMessage(error: unknown) {
    return getAdminErrorMessage(
      errorT,
      error && typeof error === "object"
        ? (error as Parameters<typeof getAdminErrorMessage>[1])
        : null,
    );
  }

  function updateAttribute(localId: string, next: AttributeDraft) {
    setAttributes((current) =>
      current.map((attribute) =>
        attribute.localId === localId ? next : attribute,
      ),
    );
  }

  function addAttribute() {
    setAttributes((current) => [
      ...current,
      createAttributeDraft({ sortOrder: nextAttributeSortOrder(current) }),
    ]);
  }

  function categoryIssue(field: "name" | "slug") {
    return submitAttempt > 0
      ? validation.categoryIssues.find((issue) => issue.field === field)
      : undefined;
  }

  function attributesFor(index: number) {
    return attributes.slice(0, index).map(attributeReferenceFromDraft);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSaving) return;

    const currentValidation = validateCategoryDraft({
      name,
      slug,
      attributes,
    });

    if (currentValidation.hasErrors) {
      setSubmitAttempt((value) => value + 1);
      return;
    }

    let categoryId = createdCategoryId;
    let startIndex = savedAttributeCount;

    setIsSaving(true);
    setFailure(null);

    try {
      if (!categoryId) {
        setCreatingCategory(true);

        try {
          const category = await createCategory.mutateAsync(
            buildCategoryPayload({ name, slug, description }),
          );
          categoryId = category.id;
          setCreatedCategoryId(category.id);
          await utils.admin.categories.list.invalidate();
        } catch (error) {
          setFailure({
            kind: "category",
            message: getErrorMessage(error),
          });
          return;
        } finally {
          setCreatingCategory(false);
        }
      }

      if (!categoryId) return;

      setProgress({ done: startIndex, total: attributes.length });

      for (let index = startIndex; index < attributes.length; index += 1) {
        const attribute = attributes[index];

        try {
          await createAttribute.mutateAsync({
            categoryId,
            ...buildAttributePayload(attribute, attributesFor(index)),
          });
          startIndex = index + 1;
          setSavedAttributeCount(index + 1);
          setProgress({
            done: index + 1,
            total: attributes.length,
          });
        } catch (error) {
          await utils.admin.categories.list.invalidate();
          setFailure({
            kind: "attribute",
            attributeName: attribute.name.trim() || t("unnamedAttribute"),
            message: getErrorMessage(error),
          });
          return;
        }
      }

      await utils.admin.categories.list.invalidate();
      onCreated(categoryId);
    } finally {
      setIsSaving(false);
      setProgress(null);
    }
  }

  return (
    <div ref={wrapperRef} className="flex flex-col gap-5">
      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${uid}-categoryName`}>{t("fields.name")}</Label>
            <Input
              id={`${uid}-categoryName`}
              data-dialog-autofocus
              value={name}
              maxLength={120}
              disabled={isLocked}
              aria-required="true"
              aria-invalid={categoryIssue("name") ? true : undefined}
              aria-describedby={
                categoryIssue("name") ? `${uid}-categoryName-error` : undefined
              }
              onChange={(event) => {
                const value = event.target.value;
                setName(value);
                if (!slugTouched) {
                  setSlug(normalizeCategorySlug(value));
                }
              }}
            />
            {categoryIssue("name") ? (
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
              disabled={isLocked}
              aria-required="true"
              aria-invalid={categoryIssue("slug") ? true : undefined}
              aria-describedby={
                categoryIssue("slug")
                  ? `${uid}-categorySlug-hint ${uid}-categorySlug-error`
                  : `${uid}-categorySlug-hint`
              }
              onChange={(event) => {
                setSlugTouched(true);
                setSlug(event.target.value);
              }}
              onBlur={() => {
                if (slugTouched) {
                  setSlug(normalizeCategorySlug(slug));
                }
              }}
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
            {categoryIssue("slug") ? (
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
            disabled={isLocked}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        {submitAttempt > 0 && validation.hasErrors ? (
          <Alert variant="danger" title={t("validationTitle")}>
            <p>{t("validationBody")}</p>
          </Alert>
        ) : null}

        {failure ? (
          failure.kind === "category" ? (
            <Alert variant="danger" title={t("createCategoryErrorTitle")}>
              <p>{failure.message}</p>
            </Alert>
          ) : (
            <Alert variant="danger" title={t("partialCreateTitle")}>
              <p>
                {t("partialCreateBody", {
                  category: name.trim() || t("untitledCategory"),
                  attribute: failure.attributeName,
                  message: failure.message,
                })}
              </p>
              <p>{t("partialCreateHint")}</p>
            </Alert>
          )
        ) : null}

        <div aria-live="polite" className="text-sm text-muted-foreground">
          {creatingCategory ? <p>{t("creatingCategory")}</p> : null}
          {progress ? (
            <p>
              {t("savingAttributesProgress", {
                done: progress.done,
                total: progress.total,
              })}
            </p>
          ) : null}
        </div>

        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-semibold text-foreground">
                {t("draftAttributesTitle")}
              </h3>
              <p className="max-w-[70ch] text-xs text-muted-foreground">
                {t("draftAttributesHint")}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isLocked}
              onClick={addAttribute}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t("addDraftAttribute")}
            </Button>
          </div>

          {attributes.length === 0 ? (
            <div className="rounded-md border border-dashed border-border-strong bg-surface p-4">
              <p className="text-sm text-muted-foreground">
                {t("draftAttributesEmpty")}
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {attributes.map((attribute, index) => (
                <li
                  key={attribute.localId}
                  className="flex flex-col gap-3 rounded-md border border-border bg-surface-subtle/50 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-foreground">
                        {attribute.name.trim() ||
                          t("newAttributeTitle", { index: index + 1 })}
                      </h4>
                      <p className="font-mono text-xs text-muted-foreground">
                        {normalizeAttributeKey(attribute.key) || "—"}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      disabled={isLocked}
                      onClick={() =>
                        setAttributes((current) =>
                          current.filter(
                            (entry) => entry.localId !== attribute.localId,
                          ),
                        )
                      }
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                      {t("removeDraftAttribute")}
                    </Button>
                  </div>
                  <AttributeDefinitionEditor
                    draft={attribute}
                    onChange={(next) =>
                      updateAttribute(attribute.localId, next)
                    }
                    siblings={attributesFor(index)}
                    groupSuggestions={groupSuggestions}
                    issues={
                      submitAttempt > 0
                        ? (validation.attributeIssues[attribute.localId] ?? [])
                        : []
                    }
                    disabled={isLocked}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          <Button type="submit" disabled={isSaving}>
            <Save aria-hidden="true" className="size-4" />
            {isSaving
              ? t("saving")
              : createdCategoryId
                ? t("retryRemainingAttributes")
                : t("createWithAttributes")}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={isSaving}
            onClick={onClose}
          >
            {createdCategoryId ? t("close") : t("cancel")}
          </Button>
        </div>
      </form>
    </div>
  );
}
