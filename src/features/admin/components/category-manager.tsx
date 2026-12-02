"use client";

import { Plus, Save, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { getAdminErrorMessage } from "@/features/admin/errors";
import { trpc } from "@/lib/trpc/react";

type AttributeDefinition = {
  id: string;
  name: string;
  key: string;
  dataType: string;
  unit: string | null;
  isRequired: boolean;
  isFilterable: boolean;
  validationRules: unknown;
  group: string | null;
  helpText: string | null;
  placeholder: string | null;
  sortOrder: number;
  showWhen: unknown;
  offerLabel: string | null;
  needLabel: string | null;
};

type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  attributeDefinitions: AttributeDefinition[];
  _count: { offers: number; needs: number };
};

const DATA_TYPES = [
  "STRING",
  "NUMBER",
  "INTEGER",
  "BOOLEAN",
  "ARRAY",
  "OBJECT",
  "DATE",
] as const;

export default function CategoryManager() {
  const t = useTranslations("Admin.categories");
  const [creating, setCreating] = useState(false);
  const list = trpc.admin.categories.list.useQuery();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex max-w-[65ch] flex-col gap-1">
          <h2 className="text-h2">{t("title")}</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("subtitle")}
          </p>
        </div>
        <Button
          type="button"
          onClick={() => setCreating((value) => !value)}
          variant={creating ? "outline" : "default"}
        >
          <Plus aria-hidden="true" className="size-4" />
          {creating ? t("cancel") : t("createTitle")}
        </Button>
      </div>

      {creating ? (
        <CategoryForm
          onDone={() => setCreating(false)}
          onCancel={() => setCreating(false)}
        />
      ) : null}

      {list.isLoading ? (
        <div className="grid gap-4">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : null}

      {list.isError ? (
        <Alert variant="danger" title={t("loadError")}>
          <p>{t("loadErrorBody")}</p>
        </Alert>
      ) : null}

      {list.data?.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border-strong bg-surface p-6">
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        </div>
      ) : null}

      <div className="grid gap-4">
        {list.data?.map((category) => (
          <CategoryCard key={category.id} category={category} />
        ))}
      </div>
    </div>
  );
}

function CategoryForm({
  category,
  onDone,
  onCancel,
}: {
  category?: Category;
  onDone: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("Admin.categories");
  const errorT = useTranslations("Admin");
  const utils = trpc.useUtils();
  const [name, setName] = useState(category?.name ?? "");
  const [slug, setSlug] = useState(category?.slug ?? "");
  const [description, setDescription] = useState(category?.description ?? "");

  const create = trpc.admin.categories.create.useMutation({
    onSuccess: async () => {
      await utils.admin.categories.list.invalidate();
      onDone();
    },
  });
  const update = trpc.admin.categories.update.useMutation({
    onSuccess: async () => {
      await utils.admin.categories.list.invalidate();
      onDone();
    },
  });
  const mutation = category ? update : create;
  const error = mutation.error;

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = {
      name,
      slug,
      description: description.trim() === "" ? null : description,
    };

    if (category) {
      update.mutate({ ...data, categoryId: category.id });
    } else {
      create.mutate(data);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border bg-background p-4 sm:p-5">
      <h3 className="text-h3">
        {category ? t("editTitle") : t("createTitle")}
      </h3>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="categoryName">{t("fields.name")}</Label>
            <Input
              id="categoryName"
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="categorySlug">{t("fields.slug")}</Label>
            <Input
              id="categorySlug"
              required
              maxLength={120}
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              aria-describedby="categorySlugHint"
            />
            <p id="categorySlugHint" className="text-xs text-muted-foreground">
              {t("fields.slugHint")}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="categoryDescription">{t("fields.description")}</Label>
          <Textarea
            id="categoryDescription"
            maxLength={1000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        {error ? (
          <Alert variant="danger" title={errorT("errors.title")}>
            <p>{getAdminErrorMessage(errorT, error)}</p>
          </Alert>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={mutation.isPending}>
            <Save aria-hidden="true" className="size-4" />
            {mutation.isPending ? t("saving") : t("save")}
          </Button>
          <Button type="button" variant="outline" onClick={onCancel}>
            {t("cancel")}
          </Button>
        </div>
      </form>
    </div>
  );
}

function CategoryCard({ category }: { category: Category }) {
  const t = useTranslations("Admin.categories");
  const errorT = useTranslations("Admin");
  const utils = trpc.useUtils();
  const [editing, setEditing] = useState(false);
  const [addingAttribute, setAddingAttribute] = useState(false);
  const [editingAttributeId, setEditingAttributeId] = useState<string | null>(
    null,
  );
  const remove = trpc.admin.categories.remove.useMutation({
    onSuccess: async () => {
      await utils.admin.categories.list.invalidate();
    },
  });
  const removeAttribute = trpc.admin.categories.removeAttribute.useMutation({
    onSuccess: async () => {
      await utils.admin.categories.list.invalidate();
    },
  });
  const usage = category._count.offers + category._count.needs;
  const deleteError = remove.error ?? removeAttribute.error;

  return (
    <section className="overflow-hidden rounded-lg border border-border bg-surface">
      <header className="flex flex-col gap-3 border-b border-border p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-h3">{category.name}</h3>
              <Badge variant={usage === 0 ? "success" : "neutral"}>
                {t("usage", {
                  offers: category._count.offers,
                  needs: category._count.needs,
                })}
              </Badge>
            </div>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {category.slug}
            </p>
            {category.description ? (
              <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-muted-foreground">
                {category.description}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditing((value) => !value)}
            >
              {editing ? t("cancel") : t("edit")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={usage > 0 || remove.isPending}
              title={usage > 0 ? t("deleteBlocked") : t("delete")}
              onClick={() => {
                if (window.confirm(t("confirmDeleteCategory"))) {
                  remove.mutate({ categoryId: category.id });
                }
              }}
            >
              <Trash2 aria-hidden="true" className="size-4" />
              {remove.isPending ? t("deleting") : t("delete")}
            </Button>
          </div>
        </div>
        {usage > 0 ? (
          <p className="text-xs text-muted-foreground">{t("deleteBlocked")}</p>
        ) : null}
      </header>

      <div className="flex flex-col gap-4 p-5">
        {editing ? (
          <CategoryForm
            category={category}
            onDone={() => setEditing(false)}
            onCancel={() => setEditing(false)}
          />
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-foreground">
            {t("attributesTitle")}
          </h4>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setAddingAttribute((value) => !value);
              setEditingAttributeId(null);
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {addingAttribute ? t("cancel") : t("addAttribute")}
          </Button>
        </div>

        {category.attributeDefinitions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("attributeEmpty")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
            {category.attributeDefinitions.map((attribute) => (
              <li key={attribute.id} className="flex flex-col gap-2 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">
                      {attribute.name}
                    </span>
                    <code className="rounded-sm bg-surface-subtle px-1.5 py-0.5 text-xs">
                      {attribute.key}
                    </code>
                    <Badge variant="outline">
                      {t(`dataTypes.${attribute.dataType}`)}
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
                    {attribute.group ? (
                      <Badge variant="outline">{attribute.group}</Badge>
                    ) : null}
                    <span className="text-xs text-muted-foreground">
                      {t("attributeFields.sortOrder")}: {attribute.sortOrder}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        setEditingAttributeId((value) =>
                          value === attribute.id ? null : attribute.id,
                        );
                        setAddingAttribute(false);
                      }}
                    >
                      {editingAttributeId === attribute.id
                        ? t("cancel")
                        : t("editAttribute")}
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      disabled={removeAttribute.isPending}
                      onClick={() => {
                        if (window.confirm(t("confirmDeleteAttribute"))) {
                          removeAttribute.mutate({
                            categoryId: category.id,
                            attributeId: attribute.id,
                          });
                        }
                      }}
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                      {t("deleteAttribute")}
                    </Button>
                  </div>
                </div>
                {attribute.offerLabel ||
                attribute.needLabel ||
                attribute.helpText ||
                attribute.placeholder ? (
                  <dl className="flex flex-col gap-1 text-xs text-muted-foreground">
                    {attribute.offerLabel ? (
                      <div className="flex gap-1">
                        <dt className="font-medium text-foreground">
                          {t("attributeFields.offerLabel")}:
                        </dt>
                        <dd>{attribute.offerLabel}</dd>
                      </div>
                    ) : null}
                    {attribute.needLabel ? (
                      <div className="flex gap-1">
                        <dt className="font-medium text-foreground">
                          {t("attributeFields.needLabel")}:
                        </dt>
                        <dd>{attribute.needLabel}</dd>
                      </div>
                    ) : null}
                    {attribute.helpText ? (
                      <div className="flex gap-1">
                        <dt className="font-medium text-foreground">
                          {t("attributeFields.helpText")}:
                        </dt>
                        <dd>{attribute.helpText}</dd>
                      </div>
                    ) : null}
                    {attribute.placeholder ? (
                      <div className="flex gap-1">
                        <dt className="font-medium text-foreground">
                          {t("attributeFields.placeholder")}:
                        </dt>
                        <dd>{attribute.placeholder}</dd>
                      </div>
                    ) : null}
                  </dl>
                ) : null}
                {attribute.validationRules ? (
                  <pre className="overflow-x-auto rounded-sm bg-surface-subtle p-2 text-xs text-muted-foreground">
                    {JSON.stringify(attribute.validationRules, null, 2)}
                  </pre>
                ) : null}
                {attribute.showWhen ? (
                  <pre className="overflow-x-auto rounded-sm bg-surface-subtle p-2 text-xs text-muted-foreground">
                    {JSON.stringify(attribute.showWhen, null, 2)}
                  </pre>
                ) : null}
                {editingAttributeId === attribute.id ? (
                  <AttributeForm
                    categoryId={category.id}
                    attribute={attribute}
                    onDone={() => setEditingAttributeId(null)}
                    onCancel={() => setEditingAttributeId(null)}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {addingAttribute ? (
          <AttributeForm
            categoryId={category.id}
            onDone={() => setAddingAttribute(false)}
            onCancel={() => setAddingAttribute(false)}
          />
        ) : null}

        {deleteError ? (
          <Alert variant="danger" title={errorT("errors.title")}>
            <p>{getAdminErrorMessage(errorT, deleteError)}</p>
          </Alert>
        ) : null}
      </div>
    </section>
  );
}

function AttributeForm({
  categoryId,
  attribute,
  onDone,
  onCancel,
}: {
  categoryId: string;
  attribute?: AttributeDefinition;
  onDone: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("Admin.categories");
  const errorT = useTranslations("Admin");
  const utils = trpc.useUtils();
  const [name, setName] = useState(attribute?.name ?? "");
  const [key, setKey] = useState(attribute?.key ?? "");
  const [dataType, setDataType] = useState<string>(
    attribute?.dataType ?? "STRING",
  );
  const [unit, setUnit] = useState(attribute?.unit ?? "");
  const [isRequired, setIsRequired] = useState(attribute?.isRequired ?? false);
  const [isFilterable, setIsFilterable] = useState(
    attribute?.isFilterable ?? false,
  );
  const [group, setGroup] = useState(attribute?.group ?? "");
  const [sortOrder, setSortOrder] = useState(String(attribute?.sortOrder ?? 0));
  const [offerLabel, setOfferLabel] = useState(attribute?.offerLabel ?? "");
  const [needLabel, setNeedLabel] = useState(attribute?.needLabel ?? "");
  const [helpText, setHelpText] = useState(attribute?.helpText ?? "");
  const [placeholder, setPlaceholder] = useState(attribute?.placeholder ?? "");
  const [rulesText, setRulesText] = useState(
    attribute?.validationRules
      ? JSON.stringify(attribute.validationRules, null, 2)
      : "",
  );
  const [showWhenText, setShowWhenText] = useState(
    attribute?.showWhen ? JSON.stringify(attribute.showWhen, null, 2) : "",
  );
  const [jsonError, setJsonError] = useState(false);
  const [showWhenError, setShowWhenError] = useState(false);

  const create = trpc.admin.categories.createAttribute.useMutation({
    onSuccess: async () => {
      await utils.admin.categories.list.invalidate();
      onDone();
    },
  });
  const update = trpc.admin.categories.updateAttribute.useMutation({
    onSuccess: async () => {
      await utils.admin.categories.list.invalidate();
      onDone();
    },
  });
  const mutation = attribute ? update : create;

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setJsonError(false);
    setShowWhenError(false);

    let validationRules: {
      min?: number;
      max?: number;
      minLength?: number;
      maxLength?: number;
      options?: (string | number | boolean)[];
    } | null = null;

    if (rulesText.trim() !== "") {
      try {
        const parsed = JSON.parse(rulesText);

        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          setJsonError(true);
          return;
        }

        validationRules = parsed as typeof validationRules;
      } catch {
        setJsonError(true);
        return;
      }
    }

    let showWhen: {
      key: string;
      equals: string | number | boolean | (string | number | boolean)[];
    } | null = null;

    if (showWhenText.trim() !== "") {
      try {
        const parsed = JSON.parse(showWhenText);

        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          setShowWhenError(true);
          return;
        }

        showWhen = parsed as typeof showWhen;
      } catch {
        setShowWhenError(true);
        return;
      }
    }

    const parsedSortOrder = Number.parseInt(sortOrder, 10);

    const data = {
      categoryId,
      name,
      key,
      dataType: dataType as (typeof DATA_TYPES)[number],
      unit: unit.trim() === "" ? null : unit,
      isRequired,
      isFilterable,
      group: group.trim() === "" ? null : group,
      sortOrder: Number.isFinite(parsedSortOrder) ? parsedSortOrder : 0,
      offerLabel: offerLabel.trim() === "" ? null : offerLabel,
      needLabel: needLabel.trim() === "" ? null : needLabel,
      helpText: helpText.trim() === "" ? null : helpText,
      placeholder: placeholder.trim() === "" ? null : placeholder,
      showWhen,
      validationRules,
    };

    if (attribute) {
      update.mutate({ ...data, attributeId: attribute.id });
    } else {
      create.mutate(data);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-4 rounded-md border border-border bg-surface-subtle/50 p-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`attributeName-${attribute?.id ?? "new"}`}>
            {t("attributeFields.name")}
          </Label>
          <Input
            id={`attributeName-${attribute?.id ?? "new"}`}
            required
            minLength={2}
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`attributeKey-${attribute?.id ?? "new"}`}>
            {t("attributeFields.key")}
          </Label>
          <Input
            id={`attributeKey-${attribute?.id ?? "new"}`}
            required
            maxLength={80}
            value={key}
            onChange={(event) => setKey(event.target.value)}
            aria-describedby={`attributeKeyHint-${attribute?.id ?? "new"}`}
          />
          <p
            id={`attributeKeyHint-${attribute?.id ?? "new"}`}
            className="text-xs text-muted-foreground"
          >
            {t("attributeFields.keyHint")}
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`attributeType-${attribute?.id ?? "new"}`}>
            {t("attributeFields.dataType")}
          </Label>
          <Select
            id={`attributeType-${attribute?.id ?? "new"}`}
            className="h-10"
            value={dataType}
            onChange={(event) => setDataType(event.target.value)}
          >
            {DATA_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`dataTypes.${type}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`attributeUnit-${attribute?.id ?? "new"}`}>
            {t("attributeFields.unit")}
          </Label>
          <Input
            id={`attributeUnit-${attribute?.id ?? "new"}`}
            maxLength={40}
            value={unit}
            onChange={(event) => setUnit(event.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-6">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 rounded border-border"
            checked={isRequired}
            onChange={(event) => setIsRequired(event.target.checked)}
          />
          {t("attributeFields.isRequired")}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 rounded border-border"
            checked={isFilterable}
            onChange={(event) => setIsFilterable(event.target.checked)}
          />
          {t("attributeFields.isFilterable")}
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`attributeGroup-${attribute?.id ?? "new"}`}>
            {t("attributeFields.group")}
          </Label>
          <Input
            id={`attributeGroup-${attribute?.id ?? "new"}`}
            maxLength={60}
            value={group}
            onChange={(event) => setGroup(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`attributeSortOrder-${attribute?.id ?? "new"}`}>
            {t("attributeFields.sortOrder")}
          </Label>
          <Input
            id={`attributeSortOrder-${attribute?.id ?? "new"}`}
            type="number"
            step={1}
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`attributeOfferLabel-${attribute?.id ?? "new"}`}>
            {t("attributeFields.offerLabel")}
          </Label>
          <Input
            id={`attributeOfferLabel-${attribute?.id ?? "new"}`}
            maxLength={120}
            value={offerLabel}
            onChange={(event) => setOfferLabel(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`attributeNeedLabel-${attribute?.id ?? "new"}`}>
            {t("attributeFields.needLabel")}
          </Label>
          <Input
            id={`attributeNeedLabel-${attribute?.id ?? "new"}`}
            maxLength={120}
            value={needLabel}
            onChange={(event) => setNeedLabel(event.target.value)}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`attributeHelpText-${attribute?.id ?? "new"}`}>
            {t("attributeFields.helpText")}
          </Label>
          <Input
            id={`attributeHelpText-${attribute?.id ?? "new"}`}
            maxLength={300}
            value={helpText}
            onChange={(event) => setHelpText(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`attributePlaceholder-${attribute?.id ?? "new"}`}>
            {t("attributeFields.placeholder")}
          </Label>
          <Input
            id={`attributePlaceholder-${attribute?.id ?? "new"}`}
            maxLength={160}
            value={placeholder}
            onChange={(event) => setPlaceholder(event.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`attributeRules-${attribute?.id ?? "new"}`}>
          {t("attributeFields.validationRules")}
        </Label>
        <Textarea
          id={`attributeRules-${attribute?.id ?? "new"}`}
          className="font-mono text-xs"
          value={rulesText}
          onChange={(event) => setRulesText(event.target.value)}
          placeholder={t("attributeFields.validationRulesPlaceholder")}
          aria-describedby={`attributeRulesHint-${attribute?.id ?? "new"}`}
        />
        <p
          id={`attributeRulesHint-${attribute?.id ?? "new"}`}
          className="text-xs text-muted-foreground"
        >
          {t("attributeFields.validationRulesHint")}
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`attributeShowWhen-${attribute?.id ?? "new"}`}>
          {t("attributeFields.showWhen")}
        </Label>
        <Textarea
          id={`attributeShowWhen-${attribute?.id ?? "new"}`}
          className="font-mono text-xs"
          value={showWhenText}
          onChange={(event) => setShowWhenText(event.target.value)}
          placeholder={'{"key": "temperatureControlled", "equals": true}'}
          aria-describedby={`attributeShowWhenHint-${attribute?.id ?? "new"}`}
        />
        <p
          id={`attributeShowWhenHint-${attribute?.id ?? "new"}`}
          className="text-xs text-muted-foreground"
        >
          {t("attributeFields.showWhenHint")}
        </p>
      </div>

      {jsonError || showWhenError ? (
        <Alert variant="danger" title={t("errors.invalidJson")} />
      ) : null}

      {mutation.error ? (
        <Alert variant="danger" title={errorT("errors.title")}>
          <p>{getAdminErrorMessage(errorT, mutation.error)}</p>
        </Alert>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={mutation.isPending}>
          <Save aria-hidden="true" className="size-4" />
          {mutation.isPending ? t("saving") : t("saveAttribute")}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
