import { MessageSquareText, Star } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import ActivateCompany from "@/features/company/components/activate-company";
import { formatDate } from "@/features/deals/format";
import { CompanyReputationPanel } from "@/features/feedback/components/company-reputation";
import { Link } from "@/i18n/navigation";
import { noIndexMetadata } from "@/lib/seo";
import { createCaller } from "@/server/api/caller";
import { auth } from "@/server/auth";
import { redirectWithoutOrganization } from "@/server/auth/redirects";
import { requireSession } from "@/server/auth/session";

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({
    locale,
    namespace: "Company.reputationPage",
  });

  return noIndexMetadata(t("title"));
}

export default function CompanyReputationPage({ params }: Props) {
  return (
    <Suspense fallback={<ReputationSkeleton />}>
      <ReputationContent params={params} />
    </Suspense>
  );
}

async function ReputationContent({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations("Company.reputationPage");
  const feedbackT = await getTranslations("Feedback");
  const session = await requireSession(locale, "/company/reputation");

  if (!session.session.activeOrganizationId) {
    const organizations = await auth.api.listOrganizations({
      headers: await headers(),
    });

    if (!organizations || organizations.length === 0) {
      redirectWithoutOrganization(locale, session.user.email);
    }

    return <ActivateCompany organizationId={organizations[0].id} />;
  }

  const caller = await createCaller();
  const overview = await caller.feedback.ownOverview();
  const reputation = {
    average: overview.summary.averageOverall,
    count: overview.summary.count,
    published: overview.summary.published,
    dimensions: overview.summary.dimensions,
  };
  const received = overview.summary.count;
  const distribution = overview.distribution;
  const distributionVisible = overview.summary.published && received > 0;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        description={t("subtitle")}
        titleAs="h2"
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <CompanyReputationPanel reputation={reputation} className="h-full" />

        <section className="flex h-full flex-col rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="text-h3">{t("distributionTitle")}</h2>
            <Badge variant="neutral">
              {t("distributionTotal", { count: received })}
            </Badge>
          </div>

          {distributionVisible ? (
            <dl className="mt-5 flex flex-col gap-2.5">
              {distribution.map((entry) => {
                const width =
                  received > 0 ? Math.round((entry.count / received) * 100) : 0;

                return (
                  <div key={entry.rating} className="flex items-center gap-3">
                    <dt className="flex w-11 shrink-0 items-center gap-1 text-sm font-medium text-foreground tabular-nums">
                      {entry.rating}
                      <Star
                        aria-hidden="true"
                        className="size-3.5 fill-warning text-warning"
                      />
                    </dt>
                    <dd className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-sm bg-border">
                        <span
                          className="block h-full bg-primary"
                          style={{ width: `${width}%` }}
                        />
                      </span>
                      <span className="w-7 text-right text-sm text-muted-foreground tabular-nums">
                        {entry.count}
                      </span>
                    </dd>
                  </div>
                );
              })}
            </dl>
          ) : (
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              {received === 0
                ? t("distributionEmpty")
                : t("distributionPending")}
            </p>
          )}
        </section>
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
          <div className="min-w-0">
            <h2 className="text-h3">{t("authoredTitle")}</h2>
            <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
              {t("authoredBody")}
            </p>
          </div>
          <Link
            href="/company/deals"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("authoredCta")}
          </Link>
        </div>

        {overview.authored.length === 0 ? (
          <EmptyState
            icon={MessageSquareText}
            title={t("authoredEmptyTitle")}
            description={t("authoredEmptyBody")}
            action={
              <Link
                href="/company/deals"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                {t("authoredCta")}
              </Link>
            }
          />
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface shadow-xs">
            {overview.authored.map((item) => {
              const dimensions = [
                item.communication !== null
                  ? {
                      label: feedbackT("company.dimensions.communication"),
                      value: item.communication,
                    }
                  : null,
                item.quality !== null
                  ? {
                      label: feedbackT("company.dimensions.quality"),
                      value: item.quality,
                    }
                  : null,
                item.timeliness !== null
                  ? {
                      label: feedbackT("company.dimensions.timeliness"),
                      value: item.timeliness,
                    }
                  : null,
              ].filter(
                (dimension): dimension is { label: string; value: number } =>
                  dimension !== null,
              );
              const listingHref = item.listing
                ? item.listing.kind === "offer"
                  ? `/offers/${item.listing.id}`
                  : `/needs/${item.listing.id}`
                : null;

              return (
                <li key={item.id} className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        <Link
                          href={`/companies/${item.subject.slug}`}
                          className="underline-offset-4 hover:text-primary hover:underline"
                        >
                          {item.subject.name}
                        </Link>
                      </p>
                      {item.listing && listingHref ? (
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          <Link
                            href={listingHref}
                            className="underline-offset-4 hover:text-primary hover:underline"
                          >
                            {item.listing.title}
                          </Link>
                        </p>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <RatingStars value={item.overall} />
                      <span className="text-sm font-semibold text-foreground tabular-nums">
                        {t("ratingValue", { value: item.overall })}
                      </span>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      {formatDate(item.createdAt.toISOString(), locale)}
                    </span>
                    {dimensions.map((dimension) => (
                      <span key={dimension.label}>
                        {dimension.label}:{" "}
                        <span className="font-medium text-foreground tabular-nums">
                          {dimension.value}/5
                        </span>
                      </span>
                    ))}
                  </div>

                  {item.comment ? (
                    <blockquote className="mt-3 border-l-2 border-border pl-3 text-sm leading-relaxed text-muted-foreground">
                      {item.comment}
                    </blockquote>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function RatingStars({ value }: { value: number }) {
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={[
            "size-3.5 shrink-0",
            star <= value
              ? "fill-warning text-warning"
              : "fill-transparent text-border",
          ].join(" ")}
        />
      ))}
    </span>
  );
}

function ReputationSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-hidden="true">
      <div className="flex flex-col gap-2 border-b border-border pb-5">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
      <Skeleton className="h-48 w-full" />
    </div>
  );
}
