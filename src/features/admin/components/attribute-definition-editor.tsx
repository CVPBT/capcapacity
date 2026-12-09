"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  type AttributeDraft,
  type AttributeDraftField,
  type AttributeReference,
  attributeDataTypes,
  createOptionDraft,
  type DraftIssue,
  findShowWhenReference,
} from "@/features/admin/category-draft";
import { normalizeAttributeKey } from "@/lib/category-naming";

type AttributeDefinitionEditorProps = {
  draft: AttributeDraft;
  onChange: (draft: AttributeDraft) => void;
  siblings: AttributeReference[];
  groupSuggestions?: string[];
  issues?: DraftIssue[];
  disabled?: boolean;
};

export function AttributeDefinitionEditor({
  draft,
  onChange,
  siblings,
  groupSuggestions = [],
  issues = [],
  disabled = false,
}: AttributeDefinitionEditorProps) {
  const t = useTranslations("Admin.categories");
  const uid = useId();

  function update(patch: Partial<AttributeDraft>) {
    onChange({ ...draft, ...patch });
  }

  function issueFor(field: AttributeDraftField) {
    return issues.find((issue) => issue.field === field)?.code;
  }

  function describedBy(...parts: (string | false | undefined)[]) {
    const value = parts.filter(Boolean).join(" ");
    return value === "" ? undefined : value;
  }

  function fieldError(field: AttributeDraftField) {
    const code = issueFor(field);

    if (!code) return null;

    return (
      <p
        id={`${uid}-${field}-error`}
        className="text-xs text-danger"
        role="alert"
      >
        {t(`validation.${code}`)}
      </p>
    );
  }

  function handleNameChange(value: string) {
    update({
      name: value,
      ...(draft.keyTouched ? {} : { key: normalizeAttributeKey(value) }),
    });
  }

  function renderOptionsEditor() {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-foreground">
            {t("attributeFields.options")}
          </p>
          <Button
            type="button"
            size="xs"
            variant="outline"
            disabled={disabled || draft.options.length >= 100}
            onClick={() =>
              update({ options: [...draft.options, createOptionDraft()] })
            }
          >
            <Plus aria-hidden="true" className="size-3.5" />
            {t("attributeFields.addOption")}
          </Button>
        </div>
        <p id={`${uid}-options-hint`} className="text-xs text-muted-foreground">
          {t("attributeFields.optionsHint")}
        </p>
        {draft.options.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {draft.options.map((option, index) => (
              <li key={option.id} className="flex items-center gap-2">
                <Label
                  htmlFor={`${uid}-option-${option.id}`}
                  className="sr-only"
                >
                  {t("attributeFields.optionValue", { index: index + 1 })}
                </Label>
                <Input
                  id={`${uid}-option-${option.id}`}
                  value={option.value}
                  maxLength={120}
                  disabled={disabled}
                  aria-invalid={issueFor("options") ? true : undefined}
                  aria-describedby={describedBy(
                    `${uid}-options-hint`,
                    issueFor("options") && `${uid}-options-error`,
                  )}
                  onChange={(event) => {
                    const value = event.target.value;
                    update({
                      options: draft.options.map((entry) =>
                        entry.id === option.id ? { ...entry, value } : entry,
                      ),
                    });
                  }}
                />
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  disabled={disabled}
                  aria-label={t("attributeFields.removeOption", {
                    index: index + 1,
                  })}
                  onClick={() =>
                    update({
                      options: draft.options.filter(
                        (entry) => entry.id !== option.id,
                      ),
                    })
                  }
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        {fieldError("options")}
      </div>
    );
  }

  const normalizedKey = normalizeAttributeKey(draft.key);
  const showWhenReference = findShowWhenReference(draft.showWhenKey, siblings);
  const rulesSupported =
    draft.dataType !== "OBJECT" &&
    draft.dataType !== "DATE" &&
    draft.dataType !== "BOOLEAN";

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${uid}-name`}>{t("attributeFields.name")}</Label>
          <Input
            id={`${uid}-name`}
            data-dialog-autofocus
            value={draft.name}
            maxLength={120}
            disabled={disabled}
            aria-required="true"
            aria-invalid={issueFor("name") ? true : undefined}
            aria-describedby={describedBy(
              issueFor("name") && `${uid}-name-error`,
            )}
            onChange={(event) => handleNameChange(event.target.value)}
          />
          {fieldError("name")}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${uid}-key`}>{t("attributeFields.key")}</Label>
          <Input
            id={`${uid}-key`}
            value={draft.key}
            maxLength={80}
            disabled={disabled}
            aria-required="true"
            aria-invalid={issueFor("key") ? true : undefined}
            aria-describedby={describedBy(
              `${uid}-key-hint`,
              issueFor("key") && `${uid}-key-error`,
            )}
            onChange={(event) =>
              update({
                key: event.target.value,
                keyTouched: true,
              })
            }
          />
          <p id={`${uid}-key-hint`} className="text-xs text-muted-foreground">
            {t("attributeFields.keyHint")}{" "}
            <span>
              {t("attributeFields.keyFinal")}:{" "}
              <code className="rounded-sm bg-surface-subtle px-1 py-0.5">
                {normalizedKey || "—"}
              </code>
            </span>
          </p>
          {fieldError("key")}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${uid}-dataType`}>
            {t("attributeFields.dataType")}
          </Label>
          <Select
            id={`${uid}-dataType`}
            className="h-10"
            value={draft.dataType}
            disabled={disabled}
            onChange={(event) =>
              update({
                dataType: event.target.value as AttributeDraft["dataType"],
              })
            }
          >
            {attributeDataTypes.map((type) => (
              <option key={type} value={type}>
                {t(`dataTypes.${type}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${uid}-unit`}>{t("attributeFields.unit")}</Label>
          <Input
            id={`${uid}-unit`}
            value={draft.unit}
            maxLength={40}
            disabled={disabled}
            onChange={(event) => update({ unit: event.target.value })}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-6">
        <div className="flex items-center gap-2">
          <input
            id={`${uid}-isRequired`}
            type="checkbox"
            className="size-4 rounded border-border focus-visible:ring-[3px] focus-visible:ring-ring/35"
            checked={draft.isRequired}
            disabled={disabled}
            onChange={(event) => update({ isRequired: event.target.checked })}
          />
          <Label htmlFor={`${uid}-isRequired`}>
            {t("attributeFields.isRequired")}
          </Label>
        </div>
        <div className="flex items-center gap-2">
          <input
            id={`${uid}-isFilterable`}
            type="checkbox"
            className="size-4 rounded border-border focus-visible:ring-[3px] focus-visible:ring-ring/35"
            checked={draft.isFilterable}
            disabled={disabled}
            onChange={(event) => update({ isFilterable: event.target.checked })}
          />
          <Label htmlFor={`${uid}-isFilterable`}>
            {t("attributeFields.isFilterable")}
          </Label>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${uid}-group`}>{t("attributeFields.group")}</Label>
          <Input
            id={`${uid}-group`}
            value={draft.group}
            maxLength={60}
            list={`${uid}-group-suggestions`}
            disabled={disabled}
            aria-describedby={`${uid}-group-hint`}
            onChange={(event) => update({ group: event.target.value })}
          />
          <datalist id={`${uid}-group-suggestions`}>
            {groupSuggestions.map((group) => (
              <option key={group} value={group} />
            ))}
          </datalist>
          <p id={`${uid}-group-hint`} className="text-xs text-muted-foreground">
            {t("attributeFields.groupHint")}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${uid}-sortOrder`}>
            {t("attributeFields.sortOrder")}
          </Label>
          <Input
            id={`${uid}-sortOrder`}
            type="number"
            step={1}
            value={draft.sortOrder}
            disabled={disabled}
            aria-invalid={issueFor("sortOrder") ? true : undefined}
            aria-describedby={describedBy(
              `${uid}-sortOrder-hint`,
              issueFor("sortOrder") && `${uid}-sortOrder-error`,
            )}
            onChange={(event) => update({ sortOrder: event.target.value })}
          />
          <p
            id={`${uid}-sortOrder-hint`}
            className="text-xs text-muted-foreground"
          >
            {t("attributeFields.sortOrderHint")}
          </p>
          {fieldError("sortOrder")}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${uid}-offerLabel`}>
            {t("attributeFields.offerLabel")}
          </Label>
          <Input
            id={`${uid}-offerLabel`}
            value={draft.offerLabel}
            maxLength={120}
            disabled={disabled}
            aria-describedby={`${uid}-label-hint`}
            onChange={(event) => update({ offerLabel: event.target.value })}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${uid}-needLabel`}>
            {t("attributeFields.needLabel")}
          </Label>
          <Input
            id={`${uid}-needLabel`}
            value={draft.needLabel}
            maxLength={120}
            disabled={disabled}
            aria-describedby={`${uid}-label-hint`}
            onChange={(event) => update({ needLabel: event.target.value })}
          />
        </div>
      </div>
      <p
        id={`${uid}-label-hint`}
        className="-mt-2 text-xs text-muted-foreground"
      >
        {t("attributeFields.labelHint")}
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${uid}-helpText`}>
            {t("attributeFields.helpText")}
          </Label>
          <Input
            id={`${uid}-helpText`}
            value={draft.helpText}
            maxLength={300}
            disabled={disabled}
            onChange={(event) => update({ helpText: event.target.value })}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${uid}-placeholder`}>
            {t("attributeFields.placeholder")}
          </Label>
          <Input
            id={`${uid}-placeholder`}
            value={draft.placeholder}
            maxLength={160}
            disabled={disabled}
            onChange={(event) => update({ placeholder: event.target.value })}
          />
        </div>
      </div>

      <fieldset className="flex flex-col gap-3 rounded-md border border-border p-3">
        <legend className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t("attributeFields.validationSection")}
        </legend>

        {draft.dataType === "STRING" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${uid}-minLength`}>
                {t("attributeFields.minLength")}
              </Label>
              <Input
                id={`${uid}-minLength`}
                type="number"
                min={0}
                step={1}
                value={draft.minLength}
                disabled={disabled}
                aria-invalid={issueFor("minLength") ? true : undefined}
                aria-describedby={describedBy(
                  issueFor("minLength") && `${uid}-minLength-error`,
                )}
                onChange={(event) => update({ minLength: event.target.value })}
              />
              {fieldError("minLength")}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${uid}-maxLength`}>
                {t("attributeFields.maxLength")}
              </Label>
              <Input
                id={`${uid}-maxLength`}
                type="number"
                min={0}
                step={1}
                value={draft.maxLength}
                disabled={disabled}
                aria-invalid={issueFor("maxLength") ? true : undefined}
                aria-describedby={describedBy(
                  issueFor("maxLength") && `${uid}-maxLength-error`,
                )}
                onChange={(event) => update({ maxLength: event.target.value })}
              />
              {fieldError("maxLength")}
            </div>
          </div>
        ) : null}

        {draft.dataType === "NUMBER" || draft.dataType === "INTEGER" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${uid}-min`}>{t("attributeFields.min")}</Label>
              <Input
                id={`${uid}-min`}
                type="number"
                step={draft.dataType === "INTEGER" ? 1 : "any"}
                value={draft.min}
                disabled={disabled}
                aria-invalid={issueFor("min") ? true : undefined}
                aria-describedby={describedBy(
                  issueFor("min") && `${uid}-min-error`,
                )}
                onChange={(event) => update({ min: event.target.value })}
              />
              {fieldError("min")}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${uid}-max`}>{t("attributeFields.max")}</Label>
              <Input
                id={`${uid}-max`}
                type="number"
                step={draft.dataType === "INTEGER" ? 1 : "any"}
                value={draft.max}
                disabled={disabled}
                aria-invalid={issueFor("max") ? true : undefined}
                aria-describedby={describedBy(
                  issueFor("max") && `${uid}-max-error`,
                )}
                onChange={(event) => update({ max: event.target.value })}
              />
              {fieldError("max")}
            </div>
          </div>
        ) : null}

        {draft.dataType === "STRING" || draft.dataType === "ARRAY"
          ? renderOptionsEditor()
          : null}

        {!rulesSupported ? (
          <p className="text-xs text-muted-foreground">
            {t("attributeFields.noRulesForType")}
          </p>
        ) : null}
      </fieldset>

      <fieldset className="flex flex-col gap-3 rounded-md border border-border p-3">
        <legend className="px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {t("attributeFields.showWhenSection")}
        </legend>

        <div className="flex items-start gap-2">
          <input
            id={`${uid}-showWhenEnabled`}
            type="checkbox"
            className="mt-0.5 size-4 rounded border-border focus-visible:ring-[3px] focus-visible:ring-ring/35"
            checked={draft.showWhenEnabled}
            disabled={disabled || siblings.length === 0}
            aria-describedby={describedBy(
              `${uid}-showWhen-hint`,
              siblings.length === 0 && `${uid}-showWhen-empty`,
            )}
            onChange={(event) =>
              update({ showWhenEnabled: event.target.checked })
            }
          />
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${uid}-showWhenEnabled`}>
              {t("attributeFields.showWhenEnabled")}
            </Label>
            <p
              id={`${uid}-showWhen-hint`}
              className="text-xs text-muted-foreground"
            >
              {t("attributeFields.showWhenHint")}
            </p>
            {siblings.length === 0 ? (
              <p
                id={`${uid}-showWhen-empty`}
                className="text-xs text-muted-foreground"
              >
                {t("attributeFields.showWhenNoSiblings")}
              </p>
            ) : null}
          </div>
        </div>

        {draft.showWhenEnabled && siblings.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${uid}-showWhenKey`}>
                {t("attributeFields.showWhenKey")}
              </Label>
              <Select
                id={`${uid}-showWhenKey`}
                className="h-10"
                value={draft.showWhenKey}
                disabled={disabled}
                aria-required="true"
                aria-invalid={issueFor("showWhenKey") ? true : undefined}
                aria-describedby={describedBy(
                  issueFor("showWhenKey") && `${uid}-showWhenKey-error`,
                )}
                onChange={(event) =>
                  update({
                    showWhenKey: event.target.value,
                    showWhenValue: "",
                  })
                }
              >
                <option value="">
                  {t("attributeFields.showWhenKeyPlaceholder")}
                </option>
                {siblings.map((sibling) => (
                  <option
                    key={sibling.id ?? sibling.key}
                    value={normalizeAttributeKey(sibling.key)}
                  >
                    {sibling.name} ({normalizeAttributeKey(sibling.key)})
                  </option>
                ))}
              </Select>
              {fieldError("showWhenKey")}
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${uid}-showWhenValue`}>
                {t("attributeFields.showWhenValue")}
              </Label>
              {showWhenReference?.dataType === "BOOLEAN" ? (
                <Select
                  id={`${uid}-showWhenValue`}
                  className="h-10"
                  value={draft.showWhenValue}
                  disabled={disabled}
                  aria-required="true"
                  aria-invalid={issueFor("showWhenValue") ? true : undefined}
                  aria-describedby={describedBy(
                    issueFor("showWhenValue") && `${uid}-showWhenValue-error`,
                  )}
                  onChange={(event) =>
                    update({ showWhenValue: event.target.value })
                  }
                >
                  <option value="">
                    {t("attributeFields.showWhenBooleanPlaceholder")}
                  </option>
                  <option value="true">{t("booleanTrue")}</option>
                  <option value="false">{t("booleanFalse")}</option>
                </Select>
              ) : showWhenReference && showWhenReference.options.length > 0 ? (
                <Select
                  id={`${uid}-showWhenValue`}
                  className="h-10"
                  value={draft.showWhenValue}
                  disabled={disabled}
                  aria-required="true"
                  aria-invalid={issueFor("showWhenValue") ? true : undefined}
                  aria-describedby={describedBy(
                    issueFor("showWhenValue") && `${uid}-showWhenValue-error`,
                  )}
                  onChange={(event) =>
                    update({ showWhenValue: event.target.value })
                  }
                >
                  <option value="">
                    {t("attributeFields.showWhenSelectPlaceholder")}
                  </option>
                  {showWhenReference.options.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  id={`${uid}-showWhenValue`}
                  type={
                    showWhenReference?.dataType === "NUMBER" ||
                    showWhenReference?.dataType === "INTEGER"
                      ? "number"
                      : "text"
                  }
                  step={showWhenReference?.dataType === "INTEGER" ? 1 : "any"}
                  value={draft.showWhenValue}
                  placeholder={t("attributeFields.showWhenExpectedPlaceholder")}
                  disabled={disabled || !showWhenReference}
                  aria-required="true"
                  aria-invalid={issueFor("showWhenValue") ? true : undefined}
                  aria-describedby={describedBy(
                    issueFor("showWhenValue") && `${uid}-showWhenValue-error`,
                  )}
                  onChange={(event) =>
                    update({ showWhenValue: event.target.value })
                  }
                />
              )}
              {fieldError("showWhenValue")}
            </div>
          </div>
        ) : null}
      </fieldset>
    </div>
  );
}
