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
import {
  type AttributeOption,
  attributeLabel,
  attributeOptions,
  isAttributeVisible,
  sortAttributeDefinitions,
} from "@/lib/listing-attributes";
import { trpc } from "@/lib/trpc/react";
import {
  isMissingAttributeValue,
  type ListingFormError,
  pickVisibleAttributeValues,
  validateListingForm,
} from "../validation";
import ListingPreview from "./listing-preview";
import { ListingQuota as ListingQuotaMeter } from "./listing-quota";
import { ListingStatusBadge } from "./listing-status-badge";

type Kind = "offer" | "need";
type Status = "DRAFT" | "ACTIVE" | "PAUSED";
type ServerError = "quota" | "attributes" | "generic";
type SubmitIntent = "draft" | "publish" | "pause" | "save";

// Tipo local e defensivo: os novos campos de AttributeDefinition são
// opcionais para manter compatibilidade com categorias antigas (e com o
// schema antes da migração).
type AttributeDefinition = {
  id: string;
  key: string;
  name: string;
  dataType: string;
  unit?: string | null;
  isRequired: boolean;
  validationRules?: unknown;
  group?: string | null;
  helpText?: string | null;
  placeholder?: string | null;
  sortOrder?: number | null;
  showWhen?: unknown;
  offerLabel?: string | null;
  needLabel?: string | null;
};

type DefinitionGroup = {
  key: string;
  rawGroup: string;
  definitions: AttributeDefinition[];
};

type FieldRules = {
  min?: number;
  max?: number;
  step?: number;
  minLength?: number;
  maxLength?: number;
};

const GROUP_LABEL_KEYS: Record<string, string> = {
  essencial: "groupEssencial",
  capacidade: "groupCapacidade",
  condicoes: "groupCondicoes",
  comercial: "groupComercial",
  atributos: "groupAttributes",
  attributes: "groupAttributes",
};

const PALLET_CAPACITY_UNIT = "lugares de palete";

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRules(value: unknown): FieldRules {
  if (!isRecord(value)) {
    return {};
  }

  return {
    min: typeof value.min === "number" ? value.min : undefined,
    max: typeof value.max === "number" ? value.max : undefined,
    step: typeof value.step === "number" ? value.step : undefined,
    minLength:
      typeof value.minLength === "number" ? value.minLength : undefined,
    maxLength:
      typeof value.maxLength === "number" ? value.maxLength : undefined,
  };
}

function toTextInputValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  return "";
}

function toNumberInputValue(value: unknown): number | "" {
  if (typeof value === "number" && Number.isFinite(value)) return value;

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);

    if (Number.isFinite(parsed)) return parsed;
  }

  return "";
}

function toArrayValue(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((entry) => String(entry));
  }

  if (typeof value === "string" && value.trim() !== "") {
    return value
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
  }

  return [];
}

function resolveSubmitIntent(submitter: HTMLElement | null): SubmitIntent {
  const value = submitter instanceof HTMLButtonElement ? submitter.value : "";

  if (value === "publish" || value === "pause" || value === "draft") {
    return value;
  }

  return "save";
}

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
  const [values, setValues] =
    useState<Record<string, unknown>>(initialAttributes);
  const [objectText, setObjectText] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, ListingFormError>>({});
  const [serverError, setServerError] = useState<ServerError | null>(null);
  const [pendingCategoryId, setPendingCategoryId] = useState<string | null>(
    null,
  );
  const [pendingIntent, setPendingIntent] = useState<SubmitIntent | null>(null);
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

  // O schema pode ainda não expor os novos campos; o cast é seguro porque
  // todos são opcionais e são lidos de forma defensiva.
  const definitions = useMemo<AttributeDefinition[]>(
    () =>
      (selected?.attributeDefinitions ??
        []) as unknown as AttributeDefinition[],
    [selected],
  );

  const groups = useMemo<DefinitionGroup[]>(() => {
    const result: DefinitionGroup[] = [];

    for (const definition of sortAttributeDefinitions(definitions)) {
      if (!isAttributeVisible(definition, values)) continue;

      const rawGroup = definition.group?.trim() ?? "";
      const key = rawGroup.toLowerCase() || "attributes";
      const existing = result.find((group) => group.key === key);

      if (existing) {
        existing.definitions.push(definition);
      } else {
        result.push({ key, rawGroup, definitions: [definition] });
      }
    }

    return result;
  }, [definitions, values]);

  const visibleDefinitions = useMemo(
    () =>
      sortAttributeDefinitions(definitions).filter((definition) =>
        isAttributeVisible(definition, values),
      ),
    [definitions, values],
  );

  const previewAttributes = useMemo(() => {
    const next: Record<string, unknown> = { ...values };

    for (const [key, raw] of Object.entries(objectText)) {
      if (!raw.trim()) continue;
      try {
        next[key] = JSON.parse(raw);
      } catch {
        // Mantém o último valor válido na pré-visualização.
      }
    }

    return next;
  }, [values, objectText]);

  const status: Status =
    initial?.status === "ACTIVE" || initial?.status === "PAUSED"
      ? initial.status
      : "DRAFT";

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
    setValues((current) => {
      const next = { ...current, [key]: value };

      // Sugestão não destrutiva para Armazenagem: quando o tipo é "Paletes",
      // propõe a unidade correspondente se ainda não houver uma escolhida.
      if (
        key === "storageType" &&
        value === "Paletes" &&
        isMissingAttributeValue(next.capacityUnit) &&
        definitions.some((definition) => definition.key === "capacityUnit")
      ) {
        next.capacityUnit = PALLET_CAPACITY_UNIT;
      }

      return next;
    });
    clearError(`attr-${key}`);
  }

  function toggleArrayOption(key: string, option: string, checked: boolean) {
    const current = toArrayValue(values[key]);
    const next = checked
      ? [...new Set([...current, option])]
      : current.filter((entry) => entry !== option);

    setValue(key, next);
  }

  function buildAttributes(): Record<string, unknown> {
    const attributes: Record<string, unknown> = { ...values };

    for (const [key, raw] of Object.entries(objectText)) {
      if (!raw.trim()) continue;
      try {
        attributes[key] = JSON.parse(raw);
      } catch {
        attributes[key] = raw;
      }
    }

    return attributes;
  }

  function formatValue(value: unknown): string {
    if (value === true) return t("yes");
    if (value === false) return t("no");
    if (Array.isArray(value)) return value.join(", ");
    if (value && typeof value === "object") return JSON.stringify(value);

    return String(value);
  }

  function errorMessage(error: ListingFormError): string {
    switch (error) {
      case "title":
        return t("titleError");
      case "option":
        return t("fieldInvalidOption");
      case "number":
        return t("fieldNumber");
      case "range":
        return t("fieldOutOfRange");
      case "length":
        return t("fieldLength");
      default:
        return t("fieldRequired");
    }
  }

  function groupLabel(group: DefinitionGroup): string {
    const key = GROUP_LABEL_KEYS[group.key];

    return key ? t(key) : group.rawGroup || t("groupAttributes");
  }

  function helpTextFor(definition: AttributeDefinition): string | null {
    const help = definition.helpText?.trim();

    if (help) return help;

    if (definition.key === "capacityUnit" && values.storageType === "Paletes") {
      return t("capacityUnitHint");
    }

    return null;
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

  function nextStatusFor(intent: SubmitIntent): Status {
    if (intent === "publish") return "ACTIVE";
    if (intent === "pause") return "PAUSED";
    if (intent === "draft") return "DRAFT";

    return status;
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setServerError(null);

    const submitter = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLElement | null;
    const intent = resolveSubmitIntent(submitter);
    setPendingIntent(intent);

    const allAttributes = buildAttributes();
    const serializableAttributes = pickVisibleAttributeValues({
      definitions,
      attributes: allAttributes,
    });

    const nextErrors = validateListingForm({
      categoryId,
      title,
      attributes: allAttributes,
      definitions,
      existingAttributes: initialAttributes,
    });

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);

      const visibleForFocus = sortAttributeDefinitions(definitions).filter(
        (definition) => isAttributeVisible(definition, allAttributes),
      );
      const fieldOrder = [
        "categoryId",
        "title",
        ...visibleForFocus.map((definition) => `attr-${definition.key}`),
      ];
      const firstInvalid = fieldOrder.find((fieldId) => nextErrors[fieldId]);
      firstErrorIdRef.current = firstInvalid ?? null;
      shouldFocusErrorRef.current = Boolean(firstInvalid);

      return;
    }

    setErrors({});

    const nextStatus = nextStatusFor(intent);
    const payload = {
      categoryId,
      title,
      description: description || undefined,
      attributes: serializableAttributes,
      status: nextStatus,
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
      setPendingIntent(null);
      setServerError(resolveServerError(error));
    }
  }

  function renderAttribute(definition: AttributeDefinition) {
    const id = `attr-${definition.key}`;
    const value = values[definition.key];
    const error = errors[id];
    const label = attributeLabel(definition, kind);
    const rules = readRules(definition.validationRules);
    const helpText = helpTextFor(definition);
    const helpId = helpText ? `${id}-help` : null;
    const errorId = error ? `${id}-error` : null;
    const describedBy =
      [helpId, errorId].filter(Boolean).join(" ") || undefined;
    const invalid = error ? true : undefined;
    const wide =
      definition.dataType === "OBJECT" ||
      (definition.dataType === "ARRAY" &&
        attributeOptions(definition).length > 0);
    const requiredMark = definition.isRequired ? (
      <span aria-hidden="true" className="text-danger">
        *
      </span>
    ) : null;
    // `required` nativo não existe para grupos de checkboxes; o texto
    // invisível garante que o leitor de ecrã anuncia a obrigatoriedade.
    const requiredText = definition.isRequired ? (
      <span className="sr-only">{t("required")}</span>
    ) : null;

    const help = helpText ? (
      <p
        id={helpId ?? undefined}
        className="text-xs leading-relaxed text-muted-foreground"
      >
        {helpText}
      </p>
    ) : null;

    const errorNode = error ? (
      <p id={errorId ?? undefined} role="alert" className="text-sm text-danger">
        {errorMessage(error)}
      </p>
    ) : null;

    const wrapperClass = wide
      ? "flex flex-col gap-2 sm:col-span-2"
      : "flex flex-col gap-2";

    if (definition.dataType === "BOOLEAN") {
      return (
        <div key={definition.id} className={wrapperClass}>
          <div className="flex items-start gap-2.5">
            <input
              id={id}
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-primary"
              checked={value === true}
              aria-invalid={invalid}
              aria-describedby={describedBy}
              onChange={(event) =>
                setValue(definition.key, event.target.checked)
              }
            />
            <div className="flex min-w-0 flex-col gap-1">
              <Label htmlFor={id} className="leading-snug">
                {label}
                {requiredMark}
                {requiredText}
              </Label>
              {help}
              {errorNode}
            </div>
          </div>
        </div>
      );
    }

    if (definition.dataType === "ARRAY") {
      const options = attributeOptions(definition);

      if (options.length > 0) {
        const selectedValues = toArrayValue(value);
        const optionValues = options.map((option) => String(option));
        const legacyValues = selectedValues.filter(
          (entry) => !optionValues.includes(entry),
        );

        return (
          <div key={definition.id} className={wrapperClass}>
            <fieldset aria-describedby={describedBy}>
              <legend className="flex items-center gap-2 text-sm leading-none font-medium text-foreground">
                {label}
                {requiredMark}
                {requiredText}
              </legend>
              <div className="mt-2 flex flex-col gap-2">
                {optionValues.map((option, index) => {
                  const optionId = index === 0 ? id : `${id}-${index}`;
                  const checked = selectedValues.includes(option);

                  return (
                    <label
                      key={optionId}
                      htmlFor={optionId}
                      className="flex items-start gap-2 text-sm leading-snug"
                    >
                      <input
                        id={optionId}
                        type="checkbox"
                        className="mt-0.5 size-4 shrink-0 accent-primary"
                        checked={checked}
                        aria-invalid={invalid}
                        aria-describedby={describedBy}
                        onChange={(event) =>
                          toggleArrayOption(
                            definition.key,
                            option,
                            event.target.checked,
                          )
                        }
                      />
                      <span>{option}</span>
                    </label>
                  );
                })}
                {legacyValues.map((entry, index) => {
                  const optionId = `${id}-legacy-${index}`;

                  return (
                    <label
                      key={optionId}
                      htmlFor={optionId}
                      className="flex items-start gap-2 text-sm leading-snug text-muted-foreground"
                    >
                      <input
                        id={optionId}
                        type="checkbox"
                        className="mt-0.5 size-4 shrink-0 accent-primary"
                        checked
                        aria-describedby={describedBy}
                        onChange={() =>
                          toggleArrayOption(definition.key, entry, false)
                        }
                      />
                      <span>{t("optionsLegacy", { value: entry })}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            {help}
            {errorNode}
          </div>
        );
      }

      return (
        <div key={definition.id} className={wrapperClass}>
          <Label htmlFor={id}>
            {label}
            {requiredMark}
          </Label>
          <Input
            id={id}
            placeholder={definition.placeholder ?? t("arrayPlaceholder")}
            value={toArrayValue(value).join(", ")}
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
          {help}
          {errorNode}
        </div>
      );
    }

    if (definition.dataType === "OBJECT") {
      const objectValue = values[definition.key];

      return (
        <div key={definition.id} className={wrapperClass}>
          <Label htmlFor={id}>
            {label}
            {requiredMark}
          </Label>
          <Textarea
            id={id}
            className="min-h-20 font-mono"
            placeholder={definition.placeholder ?? undefined}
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
          {help}
          {errorNode}
        </div>
      );
    }

    if (definition.dataType === "DATE") {
      return (
        <div key={definition.id} className={wrapperClass}>
          <Label htmlFor={id}>
            {label}
            {requiredMark}
          </Label>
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
          {help}
          {errorNode}
        </div>
      );
    }

    if (definition.dataType === "NUMBER" || definition.dataType === "INTEGER") {
      return (
        <div key={definition.id} className={wrapperClass}>
          <Label htmlFor={id}>
            {label}
            {definition.unit ? (
              <span className="font-normal text-muted-foreground">
                ({definition.unit})
              </span>
            ) : null}
            {requiredMark}
          </Label>
          <Input
            id={id}
            type="number"
            inputMode={
              definition.dataType === "INTEGER" ? "numeric" : "decimal"
            }
            min={rules.min}
            max={rules.max}
            step={rules.step ?? (definition.dataType === "INTEGER" ? 1 : "any")}
            placeholder={definition.placeholder ?? undefined}
            value={toNumberInputValue(value)}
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
          {help}
          {errorNode}
        </div>
      );
    }

    const options =
      definition.dataType === "STRING" ? attributeOptions(definition) : [];

    if (options.length > 0) {
      const currentValue = toTextInputValue(value);
      const legacy =
        currentValue !== "" &&
        !options.some((option) => String(option) === currentValue);

      return (
        <div key={definition.id} className={wrapperClass}>
          <Label htmlFor={id}>
            {label}
            {requiredMark}
          </Label>
          <Select
            id={id}
            value={currentValue}
            required={definition.isRequired}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            onChange={(event) =>
              setValue(definition.key, event.target.value || undefined)
            }
          >
            <option value="" disabled={definition.isRequired}>
              {t("chooseOption")}
            </option>
            {options.map((option: AttributeOption) => {
              const optionValue = String(option);

              return (
                <option key={optionValue} value={optionValue}>
                  {optionValue}
                </option>
              );
            })}
            {legacy ? (
              <option value={currentValue}>
                {t("optionsLegacy", { value: currentValue })}
              </option>
            ) : null}
          </Select>
          {help}
          {errorNode}
        </div>
      );
    }

    return (
      <div key={definition.id} className={wrapperClass}>
        <Label htmlFor={id}>
          {label}
          {requiredMark}
        </Label>
        <Input
          id={id}
          placeholder={definition.placeholder ?? undefined}
          minLength={rules.minLength}
          maxLength={rules.maxLength}
          value={toTextInputValue(value)}
          required={definition.isRequired}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          onChange={(event) => setValue(definition.key, event.target.value)}
        />
        {help}
        {errorNode}
      </div>
    );
  }

  if (initial && initial.status === "ARCHIVED") {
    const filledDefinitions = sortAttributeDefinitions(definitions).filter(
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
                    {attributeLabel(definition, kind)}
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

  const hasVisibleRequired = visibleDefinitions.some(
    (definition) => definition.isRequired,
  );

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
            <section
              aria-labelledby="attributes-title"
              className="flex flex-col gap-5 border-t border-border pt-6"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="attributes-title" className="text-sm font-semibold">
                  {t("attributes")}
                </h2>
                {hasVisibleRequired ? (
                  <p className="text-xs text-muted-foreground">
                    {t("requiredVisible")}
                  </p>
                ) : null}
              </div>

              {groups.map((group, index) => {
                const headingId = `attributes-group-${index}`;

                return (
                  <section
                    key={group.key}
                    aria-labelledby={headingId}
                    className="flex flex-col gap-3"
                  >
                    <h3 id={headingId} className="label-tech">
                      {groupLabel(group)}
                    </h3>
                    <div className="grid gap-5 sm:grid-cols-2">
                      {group.definitions.map(renderAttribute)}
                    </div>
                  </section>
                );
              })}
            </section>
          ) : null}
        </div>

        <aside className="flex flex-col gap-5 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto">
          <ListingPreview
            kind={kind}
            title={title}
            description={description}
            categoryName={selected?.name ?? ""}
            status={status}
            attributes={previewAttributes}
            definitions={definitions}
          />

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
            {initial ? (
              <>
                <Button
                  type="submit"
                  name="intent"
                  value="save"
                  disabled={pending}
                  className="w-full"
                >
                  {pending && pendingIntent === "save"
                    ? t("saving")
                    : t("saveChangesAction")}
                </Button>
                <Button
                  type="submit"
                  name="intent"
                  value={status === "ACTIVE" ? "pause" : "publish"}
                  variant="outline"
                  disabled={pending}
                  className="w-full"
                >
                  {pending &&
                  pendingIntent === (status === "ACTIVE" ? "pause" : "publish")
                    ? t("saving")
                    : status === "ACTIVE"
                      ? t("pauseAction")
                      : t("publishNow")}
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="submit"
                  name="intent"
                  value="draft"
                  variant="outline"
                  disabled={pending}
                  className="w-full"
                >
                  {pending && pendingIntent === "draft"
                    ? t("saving")
                    : t("saveDraftAction")}
                </Button>
                <Button
                  type="submit"
                  name="intent"
                  value="publish"
                  disabled={pending}
                  className="w-full"
                >
                  {pending && pendingIntent === "publish"
                    ? t("saving")
                    : t("publishNow")}
                </Button>
              </>
            )}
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
