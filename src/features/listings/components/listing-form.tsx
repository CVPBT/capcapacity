"use client";

import { TRPCClientError } from "@trpc/client";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Link, useRouter } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";
import {
  isMissingAttributeValue,
  type ListingFormError,
  validateListingForm,
} from "../validation";
import { ListingQuota as ListingQuotaMeter } from "./listing-quota";
import { ListingStatusBadge } from "./listing-status-badge";

type Kind = "offer" | "need";
type Status = "DRAFT" | "ACTIVE" | "PAUSED";
type ServerError = "quota" | "attributes" | "generic";

export type ListingQuota = {
  used: number;
  limit: number;
};

export type InitialListing = {
  id: string;
  categoryId: string;
  title: string;
  description: string | null;
  status: string;
  attributes: unknown;
};

type AttributeDefinition = {
  id: string;
  key: string;
  name: string;
  dataType: string;
  unit?: string | null;
  isRequired: boolean;
};

export default function ListingForm({
  kind,
  initial,
  quota,
}: {
  kind: Kind;
  initial?: InitialListing;
  quota?: ListingQuota;
}) {
  const t = useTranslations("Listings");
  const router = useRouter();
  const { data: categories, isLoading } = trpc.category.list.useQuery();

  const initialAttributes =
    initial?.attributes && typeof initial.attributes === "object"
      ? (initial.attributes as Record<string, unknown>)
      : {};

  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [status, setStatus] = useState<Status>(
    initial?.status === "ACTIVE" || initial?.status === "PAUSED"
      ? initial.status
      : "DRAFT",
  );
  const [values, setValues] =
    useState<Record<string, unknown>>(initialAttributes);
  const [objectText, setObjectText] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, ListingFormError>>({});
  const [serverError, setServerError] = useState<ServerError | null>(null);
  const [pendingCategoryId, setPendingCategoryId] = useState<string | null>(
    null,
  );
  const categoryDialogRef = useRef<HTMLDialogElement>(null);
  const firstErrorIdRef = useRef<string | null>(null);
  const shouldFocusErrorRef = useRef(false);

  // O foco tem de acontecer depois de o erro ser pintado. Um rAF no handler
  // corre antes do commit do React; o efeito abaixo corre depois.
  useEffect(() => {
    if (!shouldFocusErrorRef.current || Object.keys(errors).length === 0) {
      return;
    }

    shouldFocusErrorRef.current = false;
    const fieldId = firstErrorIdRef.current;

    if (fieldId) {
      document.getElementById(fieldId)?.focus();
    }
  }, [errors]);

  const createOffer = trpc.offer.create.useMutation();
  const createNeed = trpc.need.create.useMutation();
  const updateOffer = trpc.offer.update.useMutation();
  const updateNeed = trpc.need.update.useMutation();

  const pending =
    createOffer.isPending ||
    createNeed.isPending ||
    updateOffer.isPending ||
    updateNeed.isPending;

  const selected = useMemo(
    () => categories?.find((category) => category.id === categoryId),
    [categories, categoryId],
  );

  const quotaFull = quota ? quota.used >= quota.limit : false;
  const listHref = kind === "offer" ? "/company/offers" : "/company/needs";

  function clearError(fieldId: string) {
    setErrors((current) => {
      if (!current[fieldId]) return current;

      const next = { ...current };
      delete next[fieldId];
      return next;
    });
  }

  function setValue(key: string, value: unknown) {
    setValues((current) => ({ ...current, [key]: value }));
    clearError(`attr-${key}`);
  }

  function formatValue(value: unknown): string {
    if (value === true) return t("yes");
    if (value === false) return t("no");
    if (Array.isArray(value)) return value.join(", ");
    if (value && typeof value === "object") return JSON.stringify(value);

    return String(value);
  }

  function errorMessage(error: ListingFormError) {
    return error === "title" ? t("titleError") : t("fieldRequired");
  }

  function hasFilledAttributes() {
    return (
      Object.values(values).some((value) => !isMissingAttributeValue(value)) ||
      Object.values(objectText).some((text) => text.trim().length > 0)
    );
  }

  function applyCategory(nextCategoryId: string) {
    setCategoryId(nextCategoryId);
    setValues({});
    setObjectText({});
    setErrors({});
    setPendingCategoryId(null);
  }

  function closeCategoryDialog() {
    categoryDialogRef.current?.close();
    document.getElementById("categoryId")?.focus();
  }

  function requestCategoryChange(nextCategoryId: string) {
    if (!nextCategoryId || nextCategoryId === categoryId) return;

    if (!categoryId || !hasFilledAttributes()) {
      applyCategory(nextCategoryId);
      return;
    }

    setPendingCategoryId(nextCategoryId);
    categoryDialogRef.current?.showModal();
  }

  function cancelCategoryChange() {
    setPendingCategoryId(null);
    closeCategoryDialog();
  }

  function confirmCategoryChange() {
    if (pendingCategoryId) {
      applyCategory(pendingCategoryId);
    }

    closeCategoryDialog();
  }

  function resolveServerError(error: unknown): ServerError {
    if (error instanceof TRPCClientError) {
      if (error.message.includes("Limite do plano gratuito")) return "quota";
      if (error.data?.code === "BAD_REQUEST") return "attributes";
    }

    return "generic";
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);

    const attributes: Record<string, unknown> = { ...values };

    for (const [key, raw] of Object.entries(objectText)) {
      if (!raw.trim()) continue;
      try {
        attributes[key] = JSON.parse(raw);
      } catch {
        attributes[key] = raw;
      }
    }

    const nextErrors = validateListingForm({
      categoryId,
      title,
      attributes,
      definitions: selected?.attributeDefinitions ?? [],
    });

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);

      const fieldOrder = [
        "categoryId",
        "title",
        ...(selected?.attributeDefinitions.map(
          (definition) => `attr-${definition.key}`,
        ) ?? []),
      ];
      const firstInvalid = fieldOrder.find((fieldId) => nextErrors[fieldId]);
      firstErrorIdRef.current = firstInvalid ?? null;
      shouldFocusErrorRef.current = Boolean(firstInvalid);

      return;
    }

    setErrors({});

    const payload = {
      categoryId,
      title,
      description: description || undefined,
      attributes,
      status,
    };

    try {
      if (kind === "offer") {
        if (initial) {
          await updateOffer.mutateAsync({ ...payload, offerId: initial.id });
        } else {
          await createOffer.mutateAsync(payload);
        }
      } else if (initial) {
        await updateNeed.mutateAsync({ ...payload, needId: initial.id });
      } else {
        await createNeed.mutateAsync(payload);
      }

      router.push(listHref);
      router.refresh();
    } catch (error) {
      setServerError(resolveServerError(error));
    }
  }

  function renderField(definition: AttributeDefinition) {
    const id = `attr-${definition.key}`;
    const value = values[definition.key];
    const error = errors[id];
    const describedBy = error ? `${id}-error` : undefined;
    const invalid = error ? true : undefined;

    switch (definition.dataType) {
      case "BOOLEAN":
        return (
          <input
            id={id}
            type="checkbox"
            className="size-4"
            checked={value === true}
            required={definition.isRequired}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            onChange={(event) => setValue(definition.key, event.target.checked)}
          />
        );
      case "NUMBER":
      case "INTEGER":
        return (
          <Input
            id={id}
            type="number"
            step={definition.dataType === "INTEGER" ? "1" : "any"}
            value={typeof value === "number" ? String(value) : ""}
            required={definition.isRequired}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            onChange={(event) =>
              setValue(
                definition.key,
                event.target.value === ""
                  ? undefined
                  : Number(event.target.value),
              )
            }
          />
        );
      case "DATE":
        return (
          <Input
            id={id}
            type="date"
            value={typeof value === "string" ? value : ""}
            required={definition.isRequired}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            onChange={(event) =>
              setValue(definition.key, event.target.value || undefined)
            }
          />
        );
      case "ARRAY": {
        const arrayValue = values[definition.key];
        return (
          <Input
            id={id}
            placeholder={t("arrayPlaceholder")}
            value={Array.isArray(arrayValue) ? arrayValue.join(", ") : ""}
            required={definition.isRequired}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            onChange={(event) =>
              setValue(
                definition.key,
                event.target.value
                  .split(",")
                  .map((item) => item.trim())
                  .filter(Boolean),
              )
            }
          />
        );
      }
      case "OBJECT": {
        const objectValue = values[definition.key];
        return (
          <Textarea
            id={id}
            className="min-h-20 font-mono"
            value={
              objectText[definition.key] ??
              (objectValue === undefined ? "" : JSON.stringify(objectValue))
            }
            required={definition.isRequired}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            onChange={(event) => {
              setObjectText((current) => ({
                ...current,
                [definition.key]: event.target.value,
              }));
              clearError(id);
            }}
          />
        );
      }
      default:
        return (
          <Input
            id={id}
            value={typeof value === "string" ? value : ""}
            required={definition.isRequired}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            onChange={(event) => setValue(definition.key, event.target.value)}
          />
        );
    }
  }

  if (initial && initial.status === "ARCHIVED") {
    const definitions = selected?.attributeDefinitions ?? [];
    const filledDefinitions = definitions.filter(
      (definition) => !isMissingAttributeValue(values[definition.key]),
    );

    return (
      <div className="flex flex-col gap-6">
        <Alert variant="info" title={t("archivedTitle")}>
          {t("archivedNotice")}
        </Alert>

        <section className="flex flex-col gap-4 border-y border-border py-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-h3">{initial.title}</h2>
            <ListingStatusBadge status={initial.status} />
          </div>
          <p className="text-sm text-muted-foreground">
            {selected?.name ?? t("category")}
          </p>
          {initial.description ? (
            <p className="max-w-[65ch] text-sm leading-relaxed">
              {initial.description}
            </p>
          ) : null}
          {filledDefinitions.length > 0 ? (
            <dl className="grid gap-x-8 gap-y-4 border-t border-border pt-4 sm:grid-cols-2">
              {filledDefinitions.map((definition) => (
                <div key={definition.id} className="flex flex-col gap-0.5">
                  <dt className="text-xs text-muted-foreground">
                    {definition.name}
                  </dt>
                  <dd className="text-sm">
                    {formatValue(values[definition.key])}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          <div className="pt-1">
            <Link
              href={listHref}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {t("backToList")}
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const submitLabel = initial
    ? t("saveChanges")
    : status === "ACTIVE"
      ? t("publish")
      : status === "PAUSED"
        ? t("savePaused")
        : t("saveDraft");

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-busy={pending}
      className="flex flex-col gap-8"
    >
      {!initial && quota ? (
        <div className="flex flex-col gap-3">
          <div className="border-y border-border py-3">
            <ListingQuotaMeter
              used={quota.used}
              limit={quota.limit}
              label={t("quota", { used: quota.used, limit: quota.limit })}
            />
          </div>
          {quotaFull ? (
            <Alert
              variant="info"
              title={t("quotaReachedTitle")}
              action={
                <Link
                  href={listHref}
                  className={buttonVariants({
                    variant: "outline",
                    size: "sm",
                  })}
                >
                  {t("quotaCta")}
                </Link>
              }
            >
              {t("quotaReachedBody", { limit: quota.limit })}
            </Alert>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start lg:gap-10">
        <div className="flex min-w-0 flex-col gap-7">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <Label htmlFor="categoryId">{t("category")}</Label>
              <Select
                id="categoryId"
                required
                value={categoryId}
                aria-invalid={errors.categoryId ? true : undefined}
                aria-describedby={
                  errors.categoryId ? "categoryId-error" : undefined
                }
                onChange={(event) => requestCategoryChange(event.target.value)}
              >
                <option value="" disabled>
                  {isLoading ? "…" : t("chooseCategory")}
                </option>
                {categories?.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>
              {errors.categoryId ? (
                <p
                  id="categoryId-error"
                  role="alert"
                  className="text-sm text-danger"
                >
                  {errorMessage(errors.categoryId)}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="title">{t("title")}</Label>
              <Input
                id="title"
                required
                minLength={3}
                maxLength={120}
                value={title}
                aria-invalid={errors.title ? true : undefined}
                aria-describedby={errors.title ? "title-error" : undefined}
                onChange={(event) => {
                  setTitle(event.target.value);
                  clearError("title");
                }}
              />
              {errors.title ? (
                <p
                  id="title-error"
                  role="alert"
                  className="text-sm text-danger"
                >
                  {errorMessage(errors.title)}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="description">{t("description")}</Label>
              <Textarea
                id="description"
                maxLength={5000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </div>
          </div>

          {selected ? (
            <fieldset className="flex flex-col gap-4 border-t border-border pt-6">
              <legend className="text-sm font-semibold text-foreground">
                {t("attributes")}
              </legend>
              <div className="grid gap-5 sm:grid-cols-2">
                {selected.attributeDefinitions.map((definition) => {
                  const fieldId = `attr-${definition.key}`;
                  const error = errors[fieldId];

                  return (
                    <div
                      key={definition.id}
                      className={
                        definition.dataType === "OBJECT"
                          ? "flex flex-col gap-2 sm:col-span-2"
                          : "flex flex-col gap-2"
                      }
                    >
                      <Label htmlFor={fieldId}>
                        {definition.name}
                        {definition.unit ? ` (${definition.unit})` : ""}
                        {definition.isRequired ? (
                          <span aria-hidden="true"> *</span>
                        ) : null}
                      </Label>
                      {renderField(definition)}
                      {error ? (
                        <p
                          id={`${fieldId}-error`}
                          role="alert"
                          className="text-sm text-danger"
                        >
                          {errorMessage(error)}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </fieldset>
          ) : null}
        </div>

        <aside className="flex flex-col gap-5 lg:sticky lg:top-6">
          <div className="flex flex-col gap-2 border-t border-border pt-5 lg:border-t-0 lg:pt-0">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="status">{t("status")}</Label>
              <ListingStatusBadge status={status} />
            </div>
            <Select
              id="status"
              value={status}
              onChange={(event) => setStatus(event.target.value as Status)}
            >
              <option value="DRAFT">{t("draft")}</option>
              <option value="ACTIVE">{t("active")}</option>
              <option value="PAUSED">{t("paused")}</option>
            </Select>
          </div>

          {serverError === "quota" ? (
            <Alert
              variant="danger"
              title={t("quotaReachedTitle")}
              action={
                <Link
                  href={listHref}
                  className={buttonVariants({
                    variant: "outline",
                    size: "sm",
                  })}
                >
                  {t("quotaCta")}
                </Link>
              }
            >
              {t("quotaReachedBody", {
                limit: quota?.limit ?? 3,
              })}
            </Alert>
          ) : null}
          {serverError === "attributes" ? (
            <Alert variant="danger" title={t("error")}>
              {t("attributeServerError")}
            </Alert>
          ) : null}
          {serverError === "generic" ? (
            <Alert variant="danger" title={t("error")} />
          ) : null}

          <div className="flex flex-col gap-2 border-t border-border pt-5">
            <Button type="submit" disabled={pending} className="w-full">
              {pending ? t("saving") : submitLabel}
            </Button>
            <Link
              href={listHref}
              className={buttonVariants({
                variant: "ghost",
                size: "sm",
                className: "w-full",
              })}
            >
              {t("backToList")}
            </Link>
          </div>
        </aside>
      </div>

      <dialog
        ref={categoryDialogRef}
        aria-labelledby="category-change-title"
        aria-describedby="category-change-body"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-border bg-surface p-0 text-foreground shadow-lg backdrop:bg-foreground/40"
        onClose={() => setPendingCategoryId(null)}
      >
        <div className="flex flex-col gap-4 p-5">
          <h2 id="category-change-title" className="text-h3 font-semibold">
            {t("categoryChangeTitle")}
          </h2>
          <p
            id="category-change-body"
            className="text-sm text-muted-foreground"
          >
            {t("categoryChangeBody")}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={cancelCategoryChange}
            >
              {t("cancel")}
            </Button>
            <Button type="button" size="sm" onClick={confirmCategoryChange}>
              {t("categoryChangeConfirm")}
            </Button>
          </div>
        </div>
      </dialog>
    </form>
  );
}
