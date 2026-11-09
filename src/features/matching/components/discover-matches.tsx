"use client";

import {
  ArrowRight,
  Building2,
  FileText,
  Filter,
  LockKeyhole,
  Mail,
  Phone,
  Radar,
  Star,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatAttributeValue } from "@/features/listings/format";
import { Link } from "@/i18n/navigation";
import { trpc } from "@/lib/trpc/react";

type MatchItem = {
  id: string;
  offerId: string;
  needId: string;
  ownKind: "offer" | "need";
  own: {
    id: string;
    title: string;
    category: { name: string; slug: string };
  };
  counterpart: {
    kind: "offer" | "need";
    id: string;
    title: string;
    description: string | null;
    category: { name: string; slug: string };
    organization: { id: string; name: string; slug: string };
  };
  compatibilityScore: number;
  coverageScore: number;
  confidenceScore: number;
  contactUnlocked: boolean;
  explanation: {
    factors: Array<{
      key: string;
      label: string;
      dataType: string;
      unit: string | null;
      value: number | null;
      offerValue: unknown;
      needValue: unknown;
      status: "match" | "partial" | "mismatch" | "unknown";
      required: boolean;
    }>;
  };
};

type ProtectedContact = {
  name: string | null;
  email: string | null;
  phone: string | null;
};

type ContactQuota = {
  used: number;
  limit: number;
  remaining: number;
};

type QueryInput =
  | { scope: "all" | "offers" | "needs" }
  | { scope: "offer"; offerId: string }
  | { scope: "need"; needId: string };

function parseFilter(value: string): QueryInput {
  if (value === "offers" || value === "needs") {
    return { scope: value };
  }

  if (value.startsWith("offer:")) {
    return { scope: "offer", offerId: value.slice("offer:".length) };
  }

  if (value.startsWith("need:")) {
    return { scope: "need", needId: value.slice("need:".length) };
  }

  return { scope: "all" };
}

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

export default function DiscoverMatches() {
  const t = useTranslations("Discover");
  const [filter, setFilter] = useState("all");
  const input = useMemo(() => parseFilter(filter), [filter]);

  const filtersQuery = trpc.match.filters.useQuery();
  const matchesQuery = trpc.match.list.useQuery(input);
  const quotaQuery = trpc.match.contactQuota.useQuery();

  const offers = filtersQuery.data?.offers ?? [];
  const needs = filtersQuery.data?.needs ?? [];
  const hasListings = offers.length > 0 || needs.length > 0;
  const matches = (matchesQuery.data ?? []) as MatchItem[];
  const bestScore = matches.length
    ? Math.max(...matches.map((match) => match.compatibilityScore))
    : 0;
  const averageScore = matches.length
    ? matches.reduce((sum, match) => sum + match.compatibilityScore, 0) /
      matches.length
    : 0;

  return (
    <div className="flex flex-col gap-6">
      {matches.length > 0 ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Summary
            icon={Radar}
            label={t("summaryTotal")}
            value={String(matches.length)}
          />
          <Summary
            icon={Star}
            label={t("summaryBest")}
            value={percent(bestScore)}
          />
          <Summary
            icon={Filter}
            label={t("summaryAverage")}
            value={percent(averageScore)}
          />
        </div>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <label htmlFor="matchFilter" className="label-tech">
            {t("filterLabel")}
          </label>
          <div className="flex items-center gap-2">
            <Filter
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <Select
              id="matchFilter"
              containerClassName="w-full sm:w-80"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              disabled={filtersQuery.isLoading}
            >
              <option value="all">{t("all")}</option>
              <option value="offers">{t("allOffers")}</option>
              <option value="needs">{t("allNeeds")}</option>

              {offers.length > 0 ? (
                <optgroup label={t("offersGroup")}>
                  {offers.map((offer) => (
                    <option key={offer.id} value={`offer:${offer.id}`}>
                      {offer.title}
                    </option>
                  ))}
                </optgroup>
              ) : null}

              {needs.length > 0 ? (
                <optgroup label={t("needsGroup")}>
                  {needs.map((need) => (
                    <option key={need.id} value={`need:${need.id}`}>
                      {need.title}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </Select>
          </div>
        </div>

        {matchesQuery.data ? (
          <p className="text-sm text-muted-foreground">
            {t("results", { count: matchesQuery.data.length })}
          </p>
        ) : null}
      </div>

      {filtersQuery.isLoading ? <ListSkeleton /> : null}

      {filtersQuery.isError ? (
        <Alert
          variant="danger"
          title={t("loadErrorTitle")}
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => void filtersQuery.refetch()}
            >
              {t("retry")}
            </Button>
          }
        >
          {t("loadErrorBody")}
        </Alert>
      ) : null}

      {!filtersQuery.isLoading && !filtersQuery.isError && !hasListings ? (
        <EmptyState
          icon={Radar}
          title={t("noListingsTitle")}
          description={t("noListingsBody")}
          action={
            <div className="flex flex-wrap gap-2">
              <Link
                href="/company/offers/new"
                className="inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-[0.8125rem] font-medium hover:bg-surface-subtle"
              >
                {t("createOffer")}
              </Link>
              <Link
                href="/company/needs/new"
                className="inline-flex h-8 items-center rounded-sm border border-border-strong bg-surface px-3 text-[0.8125rem] font-medium hover:bg-surface-subtle"
              >
                {t("createNeed")}
              </Link>
            </div>
          }
        />
      ) : null}

      {hasListings && matchesQuery.isLoading ? <ListSkeleton /> : null}

      {matchesQuery.isError ? (
        <Alert
          variant="danger"
          title={t("loadErrorTitle")}
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => void matchesQuery.refetch()}
            >
              {t("retry")}
            </Button>
          }
        >
          {t("loadErrorBody")}
        </Alert>
      ) : null}

      {hasListings &&
      matchesQuery.isSuccess &&
      matchesQuery.data.length === 0 ? (
        <EmptyState
          icon={Radar}
          title={t("noMatchesTitle")}
          description={t("noMatchesBody")}
        />
      ) : null}

      {matchesQuery.data && matchesQuery.data.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {matches.map((match, index) => (
            <li key={match.id}>
              <MatchCard
                match={match}
                isBest={index === 0}
                quota={quotaQuery.data}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function MatchCard({
  match,
  isBest,
  quota,
}: {
  match: MatchItem;
  isBest: boolean;
  quota: ContactQuota | undefined;
}) {
  const t = useTranslations("Discover");
  const locale = useLocale();
  const utils = trpc.useUtils();
  const [wantsContact, setWantsContact] = useState(false);
  const contactQuery = trpc.match.contact.useQuery(
    { offerId: match.offerId, needId: match.needId },
    { enabled: wantsContact && match.contactUnlocked },
  );
  const unlock = trpc.match.unlockContact.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.match.list.invalidate(),
        utils.match.contactQuota.invalidate(),
      ]);
    },
  });
  const contact: ProtectedContact | null =
    unlock.data?.contact ?? contactQuery.data?.contact ?? null;
  const currentQuota = unlock.data?.quota ?? quota;
  const contactError = unlock.isError || contactQuery.isError;
  const contactBusy = unlock.isPending || contactQuery.isFetching;

  const score = match.compatibilityScore;
  const scoreVariant =
    score >= 0.75 ? "success" : score >= 0.45 ? "warning" : "neutral";

  const listingHref =
    match.counterpart.kind === "offer"
      ? `/offers/${match.counterpart.id}`
      : `/needs/${match.counterpart.id}`;

  function formatFactor(
    value: unknown,
    factor: MatchItem["explanation"]["factors"][number],
  ) {
    return formatAttributeValue({
      dataType: factor.dataType,
      unit: factor.unit,
      value,
      locale,
      yes: t("yes"),
      no: t("no"),
    });
  }

  return (
    <article
      className={
        isBest
          ? "flex flex-col gap-4 rounded-lg border border-accent/60 bg-surface p-4 shadow-sm sm:p-5"
          : "flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 shadow-xs sm:p-5"
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline">
              {match.ownKind === "offer" ? t("ownOffer") : t("ownNeed")}
            </Badge>
            <span className="truncate">{match.own.title}</span>
            <ArrowRight aria-hidden="true" className="size-3.5" />
            <Badge variant="neutral">
              {match.counterpart.kind === "offer"
                ? t("counterpartOffer")
                : t("counterpartNeed")}
            </Badge>
          </div>

          <div className="flex flex-col gap-1">
            <Link
              href={listingHref}
              className="font-heading text-h3 leading-snug hover:text-primary"
            >
              {match.counterpart.title}
            </Link>
            <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
              <Building2 aria-hidden="true" className="size-3.5" />
              <Link
                href={`/companies/${match.counterpart.organization.slug}`}
                className="hover:text-primary"
              >
                {match.counterpart.organization.name}
              </Link>
              <span aria-hidden="true">·</span>
              <span>{match.counterpart.category.name}</span>
            </p>
          </div>

          {match.counterpart.description ? (
            <p className="max-w-[70ch] text-sm text-muted-foreground">
              {match.counterpart.description}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col items-end gap-1.5">
          {isBest ? (
            <Badge variant="accent">
              <Star aria-hidden="true" className="size-3" />
              {t("bestMatch")}
            </Badge>
          ) : null}
          <Badge variant={scoreVariant} className="text-sm">
            {percent(score)}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {t("compatibility")}
          </span>
        </div>
      </div>

      <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-3">
        <Measure label={t("compatibility")} value={match.compatibilityScore} />
        <Measure label={t("coverage")} value={match.coverageScore} />
        <Measure label={t("confidence")} value={match.confidenceScore} />
      </div>

      {match.explanation.factors.length > 0 ? (
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <div className="flex items-baseline justify-between gap-3">
            <p className="label-tech">{t("factors")}</p>
            <p className="text-xs text-muted-foreground">{t("factorLegend")}</p>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {match.explanation.factors.map((factor) => (
              <li
                key={factor.key}
                className="flex flex-col gap-2 rounded-md border border-border bg-background p-3 text-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate font-medium">
                    {factor.label}
                    {factor.required ? (
                      <span aria-hidden="true" className="text-danger">
                        {" "}
                        *
                      </span>
                    ) : null}
                  </span>
                  <Badge variant={statusVariant(factor.status)}>
                    {t(`factorStatus.${factor.status}`)}
                  </Badge>
                </div>

                <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="label-tech block text-[0.625rem]">
                      {t("offered")}
                    </span>
                    <span className="block truncate text-foreground">
                      {formatFactor(factor.offerValue, factor)}
                    </span>
                  </div>
                  <ArrowRight
                    aria-hidden="true"
                    className="mb-0.5 size-3 text-muted-foreground"
                  />
                  <div className="min-w-0 text-right">
                    <span className="label-tech block text-[0.625rem]">
                      {t("required")}
                    </span>
                    <span className="block truncate text-foreground">
                      {formatFactor(factor.needValue, factor)}
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-col gap-3 border-t border-border pt-4">
        {contact ? (
          <>
            <div className="flex items-center gap-2">
              <p className="label-tech">{t("contactUnlocked")}</p>
            </div>
            <div className="flex flex-col gap-1.5 text-sm">
              {contact.name ? <p>{contact.name}</p> : null}
              {contact.email ? (
                <a
                  href={`mailto:${contact.email}`}
                  className="flex items-center gap-2 text-primary underline-offset-4 hover:underline"
                >
                  <Mail aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">{contact.email}</span>
                </a>
              ) : null}
              {contact.phone ? (
                <p className="flex items-center gap-2">
                  <Phone
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                  {contact.phone}
                </p>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <LockKeyhole
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
              <p className="text-sm font-medium">{t("contactTitle")}</p>
            </div>
            <p className="max-w-[70ch] text-sm text-muted-foreground">
              {t("contactLockedBody")}
            </p>

            {match.contactUnlocked ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                disabled={contactBusy}
                onClick={() => {
                  setWantsContact(true);
                  if (contactQuery.isError) {
                    void contactQuery.refetch();
                  }
                }}
              >
                {contactBusy ? t("loadingContact") : t("viewContact")}
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  size="sm"
                  className="w-fit"
                  disabled={contactBusy || currentQuota?.remaining === 0}
                  onClick={() =>
                    unlock.mutate({
                      offerId: match.offerId,
                      needId: match.needId,
                    })
                  }
                >
                  <LockKeyhole aria-hidden="true" className="size-4" />
                  {unlock.isPending
                    ? t("unlockingContact")
                    : t("unlockContact")}
                </Button>
                {currentQuota ? (
                  <p className="text-xs text-muted-foreground">
                    {currentQuota.remaining > 0
                      ? t("quotaRemaining", {
                          remaining: currentQuota.remaining,
                          limit: currentQuota.limit,
                        })
                      : t("quotaExhausted")}
                  </p>
                ) : null}
              </>
            )}

            {contactError ? (
              <p role="alert" className="text-xs text-danger">
                {t("unlockError")}
              </p>
            ) : null}
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <Link
          href={listingHref}
          className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-border-strong bg-surface px-3 text-[0.8125rem] font-medium hover:border-primary/35 hover:bg-surface-subtle"
        >
          <FileText aria-hidden="true" className="size-3.5" />
          {t("viewListing")}
        </Link>
        <Link
          href={`/companies/${match.counterpart.organization.slug}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-border-strong bg-surface px-3 text-[0.8125rem] font-medium hover:border-primary/35 hover:bg-surface-subtle"
        >
          <Building2 aria-hidden="true" className="size-3.5" />
          {t("viewCompany")}
        </Link>
      </div>
    </article>
  );
}

function Summary({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Radar;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4 shadow-xs">
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-surface-subtle text-muted-foreground">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-heading text-h3 leading-none">{value}</p>
      </div>
    </div>
  );
}

function Measure({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{label}</span>
        <span className="font-medium text-foreground">{percent(value)}</span>
      </div>
      <div
        aria-hidden="true"
        className="h-1.5 overflow-hidden rounded-sm bg-surface-subtle"
      >
        <span
          className="block h-full bg-success"
          style={{ width: percent(value) }}
        />
      </div>
    </div>
  );
}

function statusVariant(
  status: MatchItem["explanation"]["factors"][number]["status"],
) {
  switch (status) {
    case "match":
      return "success" as const;
    case "partial":
      return "warning" as const;
    case "mismatch":
      return "danger" as const;
    default:
      return "neutral" as const;
  }
}

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <Skeleton className="h-40 w-full rounded-lg" />
      <Skeleton className="h-40 w-full rounded-lg" />
      <Skeleton className="h-40 w-full rounded-lg" />
    </div>
  );
}
