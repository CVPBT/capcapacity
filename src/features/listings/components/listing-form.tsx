"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

type Kind = "offer" | "need";

type AttributeDefinition = {
  id: string;
  key: string;
  name: string;
  dataType: string;
  unit?: string | null;
  isRequired: boolean;
};

export default function ListingForm({ kind }: { kind: Kind }) {
  const t = useTranslations("Listings");
  const router = useRouter();
  const { data: categories, isLoading } = trpc.category.list.useQuery();

  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "ACTIVE">("DRAFT");
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [objectText, setObjectText] = useState<Record<string, string>>({});
  const [hasError, setHasError] = useState(false);

  const createOffer = trpc.offer.create.useMutation();
  const createNeed = trpc.need.create.useMutation();
  const pending = createOffer.isPending || createNeed.isPending;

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
        await createOffer.mutateAsync(payload);
      } else {
        await createNeed.mutateAsync(payload);
      }

      router.push(kind === "offer" ? "/app/ofertas" : "/app/necessidades");
      router.refresh();
    } catch {
      setHasError(true);
    }
  }

  function renderField(definition: AttributeDefinition) {
    const id = `attr-${definition.key}`;

    switch (definition.dataType) {
      case "BOOLEAN":
        return (
          <input
            id={id}
            type="checkbox"
            className="size-4"
            checked={values[definition.key] === true}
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
            value={
              typeof values[definition.key] === "number"
                ? String(values[definition.key])
                : ""
            }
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
            value={
              typeof values[definition.key] === "string"
                ? String(values[definition.key])
                : ""
            }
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
      case "OBJECT":
        return (
          <textarea
            id={id}
            className="min-h-20 rounded-md border border-neutral-300 p-2 font-mono text-sm"
            value={objectText[definition.key] ?? ""}
            onChange={(event) =>
              setObjectText((current) => ({
                ...current,
                [definition.key]: event.target.value,
              }))
            }
          />
        );
      default:
        return (
          <Input
            id={id}
            value={
              typeof values[definition.key] === "string"
                ? String(values[definition.key])
                : ""
            }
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
          onChange={(event) =>
            setStatus(event.target.value as "DRAFT" | "ACTIVE")
          }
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
