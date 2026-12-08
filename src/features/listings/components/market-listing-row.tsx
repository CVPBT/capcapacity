"use client";

import { ArrowUpRight, MapPin, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { ListingReputation } from "@/features/listings/components/listing-reputation";
import { monogram } from "@/features/listings/format";
import { Link } from "@/i18n/navigation";

type ListingRowItem = {
  id: string;
  title: string;
  category: { name: string };
  organization: {
    name: string;
    slug: string;
    profile: { location: string | null } | null;
  };
  reputation: {
    average: number | null;
    count: number;
    published: boolean;
  };
};

type AttributeChip = {
  key: string;
  label: string;
  value: string;
};

export type MarketListingRowProps = {
  item: ListingRowItem;
  href: string;
  actionLabel: string;
  chips: AttributeChip[];
  score?: number | null;
  verified?: boolean;
  distance?: number | null;
};

export function MarketListingRow({
  item,
  href,
  actionLabel,
  chips,
  score = null,
  verified = false,
  distance = null,
}: MarketListingRowProps) {
  const t = useTranslations("Public");
  const tGate = useTranslations("Contracts.gate");
  const org = item.organization;

  return (
    <li className="group rounded-xl border border-border bg-surface p-5 shadow-xs transition-[border-color,box-shadow] hover:border-primary/25 hover:shadow-sm sm:p-6">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_15rem] lg:items-start lg:gap-10">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Badge variant="outline">{item.category.name}</Badge>
            {score !== null ? (
              <Badge variant="accent">{t("matchScore", { score })}</Badge>
            ) : null}
            {verified ? (
              <span className="inline-flex items-center gap-1 text-xs text-success">
                <ShieldCheck aria-hidden="true" className="size-3.5" />
                {t("verified")}
              </span>
            ) : null}
          </div>

          <h2 className="mt-2.5 text-xl leading-snug font-semibold tracking-[-0.015em] text-balance">
            <Link
              href={href}
              className="underline-offset-4 transition-colors hover:text-primary hover:underline"
            >
              {item.title}
            </Link>
          </h2>

          {chips.length > 0 ? (
            <dl className="mt-4 flex flex-wrap gap-x-7 gap-y-2 border-t border-border pt-3 text-xs">
              {chips.map((chip) => (
                <div key={chip.key} className="min-w-0">
                  <dt className="text-muted-foreground">{chip.label}</dt>
                  <dd className="font-medium text-foreground tabular-nums">
                    <span aria-hidden="true">{chip.value}</span>
                    <span className="sr-only">{tGate("badge")}</span>
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>

        <div className="flex flex-col gap-4 border-t border-border pt-4 lg:items-end lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
          <Link
            href={`/companies/${org.slug}`}
            className="flex w-full min-w-0 max-w-full items-center gap-2.5 text-left hover:text-primary"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-sm bg-primary text-[0.6875rem] font-semibold text-primary-foreground">
              {monogram(org.name)}
            </span>
            <span className="min-w-0">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-sm font-medium">{org.name}</span>
                <ListingReputation reputation={item.reputation} />
              </span>
              {org.profile?.location ? (
                <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin aria-hidden="true" className="size-3 shrink-0" />
                  <span className="truncate">
                    {org.profile.location}
                    {distance !== null
                      ? ` · ${t("distance", { km: distance })}`
                      : null}
                  </span>
                </span>
              ) : null}
            </span>
          </Link>

          <Link
            href={href}
            aria-label={`${actionLabel}: ${item.title}`}
            className="inline-flex h-9 w-full items-center justify-between gap-2 border border-border-strong bg-surface px-3 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-surface-subtle lg:w-auto"
          >
            {actionLabel}
            <ArrowUpRight aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </div>
    </li>
  );
}
