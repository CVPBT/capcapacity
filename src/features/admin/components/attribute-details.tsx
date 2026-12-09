"use client";

import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  type AttributeShowWhen,
  readShowWhen,
  readValidationRules,
} from "@/features/admin/category-draft";
import { normalizeAttributeKey } from "@/lib/category-naming";
import type { AdminAttributeDefinition } from "./category-types";

function readableShowWhenValue(
  value: AttributeShowWhen["equals"],
  t: (key: string) => string,
): string {
  function format(entry: string | number | boolean) {
    if (typeof entry === "boolean") {
      return entry ? t("booleanTrue") : t("booleanFalse");
    }

    return String(entry);
  }

  return Array.isArray(value) ? value.map(format).join(", ") : format(value);
}

export function AttributeDetails({
  attribute,
  siblings,
}: {
  attribute: AdminAttributeDefinition;
  siblings: AdminAttributeDefinition[];
}) {
  const t = useTranslations("Admin.categories");
  const rules = readValidationRules(attribute.validationRules);
  const showWhen = readShowWhen(attribute.showWhen);
  const hasRules = Object.keys(rules).length > 0;
  const hasDetails =
    Boolean(attribute.offerLabel) ||
    Boolean(attribute.needLabel) ||
    Boolean(attribute.helpText) ||
    Boolean(attribute.placeholder) ||
    hasRules ||
    showWhen !== null;

  if (!hasDetails) return null;

  const showWhenReference = showWhen
    ? siblings.find(
        (sibling) =>
          normalizeAttributeKey(sibling.key) ===
          normalizeAttributeKey(showWhen.key),
      )
    : undefined;

  return (
    <details className="group rounded-sm border border-border/70 bg-surface-subtle/40">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-2 py-1.5 text-xs font-medium text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring/35">
        <ChevronDown
          aria-hidden="true"
          className="size-3.5 transition-transform group-open:rotate-180"
        />
        {t("attributeDetails")}
      </summary>
      <div className="flex flex-col gap-3 border-t border-border/70 p-3">
        <dl className="grid gap-2 text-xs sm:grid-cols-2">
          {attribute.offerLabel ? (
            <div className="flex flex-col gap-0.5">
              <dt className="font-medium text-foreground">
                {t("attributeFields.offerLabel")}
              </dt>
              <dd className="text-muted-foreground">{attribute.offerLabel}</dd>
            </div>
          ) : null}
          {attribute.needLabel ? (
            <div className="flex flex-col gap-0.5">
              <dt className="font-medium text-foreground">
                {t("attributeFields.needLabel")}
              </dt>
              <dd className="text-muted-foreground">{attribute.needLabel}</dd>
            </div>
          ) : null}
          {attribute.helpText ? (
            <div className="flex flex-col gap-0.5">
              <dt className="font-medium text-foreground">
                {t("attributeFields.helpText")}
              </dt>
              <dd className="text-muted-foreground">{attribute.helpText}</dd>
            </div>
          ) : null}
          {attribute.placeholder ? (
            <div className="flex flex-col gap-0.5">
              <dt className="font-medium text-foreground">
                {t("attributeFields.placeholder")}
              </dt>
              <dd className="text-muted-foreground">{attribute.placeholder}</dd>
            </div>
          ) : null}
        </dl>

        {hasRules ? (
          <div className="flex flex-col gap-1 text-xs">
            <p className="font-medium text-foreground">
              {t("attributeFields.validationSection")}
            </p>
            <dl className="grid gap-1 text-muted-foreground sm:grid-cols-2">
              {rules.min !== undefined ? (
                <div className="flex gap-1">
                  <dt>{t("rules.min")}:</dt>
                  <dd>{rules.min}</dd>
                </div>
              ) : null}
              {rules.max !== undefined ? (
                <div className="flex gap-1">
                  <dt>{t("rules.max")}:</dt>
                  <dd>{rules.max}</dd>
                </div>
              ) : null}
              {rules.minLength !== undefined ? (
                <div className="flex gap-1">
                  <dt>{t("rules.minLength")}:</dt>
                  <dd>{rules.minLength}</dd>
                </div>
              ) : null}
              {rules.maxLength !== undefined ? (
                <div className="flex gap-1">
                  <dt>{t("rules.maxLength")}:</dt>
                  <dd>{rules.maxLength}</dd>
                </div>
              ) : null}
              {rules.options && rules.options.length > 0 ? (
                <div className="flex gap-1 sm:col-span-2">
                  <dt>{t("rules.options")}:</dt>
                  <dd>
                    {rules.options.map((option) => String(option)).join(", ")}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        ) : null}

        {showWhen ? (
          <p className="text-xs text-muted-foreground">
            {t("showWhenSummary", {
              attribute: showWhenReference?.name ?? showWhen.key,
              value: readableShowWhenValue(showWhen.equals, t),
            })}
          </p>
        ) : null}
      </div>
    </details>
  );
}
