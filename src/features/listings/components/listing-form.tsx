"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

type Kind = "offer" | "need";
type Status = "DRAFT" | "ACTIVE" | "PAUSED";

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
}: {
  kind: Kind;
  initial?: InitialListing;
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
    (initial?.status as Status) ?? "DRAFT",
  );
  const [values, setValues] =
    useState<Record<string, unknown>>(initialAttributes);
  const [objectText, setObjectText] = useState<Record<string, string>>({});
  const [hasError, setHasError] = useState(false);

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

  function setValue(key: string, value: unknown) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHasError(false);

    const attributes: Record<string, unknown> = { ...values };

    for (const [key, raw] of Object.entries(objectText)) {
      if (!raw.trim()) continue;
      try {
        attributes[key] = JSON.parse(raw);
      } catch {
        attributes[key] = raw;
      }
    }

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

      router.push(kind === "offer" ? "/app/offers" : "/app/needs");
      router.refresh();
    } catch {
      setHasError(true);
    }
  }

  function renderField(definition: AttributeDefinition) {
    const id = `attr-${definition.key}`;
    const value = values[definition.key];

    switch (definition.dataType) {
      case "BOOLEAN":
        return (
          <input
            id={id}
            type="checkbox"
            className="size-4"
            checked={value === true}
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
            placeholder="separa por vírgulas"
            value={Array.isArray(arrayValue) ? arrayValue.join(", ") : ""}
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
          <textarea
            id={id}
            className="min-h-20 rounded-md border border-neutral-300 p-2 font-mono text-sm"
            value={
              objectText[definition.key] ??
              (objectValue === undefined ? "" : JSON.stringify(objectValue))
            }
            onChange={(event) =>
              setObjectText((current) => ({
                ...current,
                [definition.key]: event.target.value,
              }))
            }
          />
        );
      }
      default:
        return (
          <Input
            id={id}
            value={typeof value === "string" ? value : ""}
            onChange={(event) => setValue(definition.key, event.target.value)}
          />
        );
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="categoryId">{t("category")}</Label>
        <select
          id="categoryId"
          required
          className="h-9 rounded-md border border-neutral-300 bg-white px-2"
          value={categoryId}
          onChange={(event) => {
            setCategoryId(event.target.value);
            setValues({});
            setObjectText({});
          }}
        >
          <option value="" disabled>
            {isLoading ? "…" : t("chooseCategory")}
          </option>
          {categories?.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="title">{t("title")}</Label>
        <Input
          id="title"
          required
          minLength={3}
          maxLength={120}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="description">{t("description")}</Label>
        <textarea
          id="description"
          className="min-h-24 rounded-md border border-neutral-300 p-2 text-sm"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>

      {selected ? (
        <fieldset className="flex flex-col gap-4">
          <legend className="text-sm font-medium text-neutral-500">
            {t("attributes")}
          </legend>
          {selected.attributeDefinitions.map((definition) => (
            <div key={definition.id} className="flex flex-col gap-2">
              <Label htmlFor={`attr-${definition.key}`}>
                {definition.name}
                {definition.unit ? ` (${definition.unit})` : ""}
                {definition.isRequired ? " *" : ""}
              </Label>
              {renderField(definition)}
            </div>
          ))}
        </fieldset>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="status">{t("status")}</Label>
        <select
          id="status"
          className="h-9 rounded-md border border-neutral-300 bg-white px-2"
          value={status}
          onChange={(event) => setStatus(event.target.value as Status)}
        >
          <option value="DRAFT">{t("draft")}</option>
          <option value="ACTIVE">{t("active")}</option>
        </select>
      </div>

      {hasError ? (
        <p className="text-sm text-destructive">{t("error")}</p>
      ) : null}

      <Button type="submit" disabled={pending || !categoryId}>
        {t("submit")}
      </Button>
    </form>
  );
}
