"use client";

import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import {
  attributeLabel,
  isAttributeVisible,
  sortAttributeDefinitions,
} from "@/lib/listing-attributes";
import { formatAttributeValue } from "../format";
import { isMissingAttributeValue } from "../validation";
import { ListingStatusBadge } from "./listing-status-badge";

export type ListingPreviewAttribute = {
  key: string;
  name: string;
  dataType: string;
  unit?: string | null;
  isRequired: boolean;
  group?: string | null;
  sortOrder?: number | null;
  showWhen?: unknown;
  offerLabel?: string | null;
  needLabel?: string | null;
};

type Props = {
  kind: "offer" | "need";
  title: string;
  description: string;
  categoryName: string | null;
  status: string;
  availabilityLabel?: string;
  attributes: Record<string, unknown>;
  definitions: ListingPreviewAttribute[];
};

export default function ListingPreview({
  kind,
  title,
  description,
  categoryName,
  status,
  availabilityLabel,
  attributes,
  definitions,
}: Props) {
  const t = useTranslations("Listings");
  const locale = useLocale();

  const visible = sortAttributeDefinitions(definitions).filter(
    (definition) =>
      isAttributeVisible(definition, attributes) &&
      !isMissingAttributeValue(attributes[definition.key]),
  );

  return (
    <aside
      aria-labelledby="listing-preview-title"
      className="flex flex-col gap-3"
    >
      <h2
        id="listing-preview-title"
        className="label-tech text-muted-foreground"
      >
        {t("previewTitle")}
      </h2>

      <div className="flex flex-col gap-4 border border-border border-t-2 border-t-primary bg-surface p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{categoryName || t("category")}</Badge>
          <Badge variant="neutral">
            {kind === "offer" ? t("offers") : t("needs")}
          </Badge>
        </div>

        {availabilityLabel ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">
              {t("availabilityLabel")}:
            </span>{" "}
            {availabilityLabel}
          </p>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <h3 className="text-h3 leading-snug break-words">
            {title.trim() || t("previewUntitled")}
          </h3>
          {description.trim() ? (
            <p className="line-clamp-4 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
              {description}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("previewNoDescription")}
            </p>
          )}
        </div>

        {visible.length > 0 ? (
          <dl className="flex flex-col gap-2.5 border-t border-border pt-4">
            {visible.map((definition) => (
              <div
                key={definition.key}
                className="flex items-baseline justify-between gap-4"
              >
                <dt className="min-w-0 text-xs tracking-[0.03em] text-muted-foreground">
                  {attributeLabel(definition, kind)}
                </dt>
                <dd className="shrink-0 text-right text-sm font-medium text-foreground tabular-nums">
                  {formatAttributeValue({
                    dataType: definition.dataType,
                    unit: definition.unit,
                    value: attributes[definition.key],
                    locale,
                    yes: t("yes"),
                    no: t("no"),
                  })}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="border-t border-border pt-4 text-sm text-muted-foreground">
            {t("previewEmpty")}
          </p>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t("previewNote")}
          </p>
          <ListingStatusBadge status={status} />
        </div>
      </div>
    </aside>
  );
}
