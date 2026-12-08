import { ArrowLeft, ArrowRight, MessageSquare, Search } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Link } from "@/i18n/navigation";
import { requirePlatformAdmin } from "@/server/auth/platform-admin";
import { getPrisma } from "@/server/db/client";
import {
  ADMIN_FEEDBACK_PAGE_SIZE,
  listFeedbackForAdmin,
} from "@/server/modules/feedback/service";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const instant = false;

const RATING_VALUES = [5, 4, 3, 2, 1];

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Admin.feedback" });

  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

export default async function AdminFeedbackPage({
  params,
  searchParams,
}: Props) {
  const { locale } = await params;
  await requirePlatformAdmin(locale);
  const t = await getTranslations("Admin.feedback");
  const tFeedback = await getTranslations("Feedback.dialog");
  const format = await getFormatter();

  const raw = await searchParams;
  const organization = readParam(raw.organization).trim().slice(0, 120);
  const rating = parseRating(raw.rating);
  const page = parsePage(raw.page);

  const feedback = await listFeedbackForAdmin(getPrisma(), {
    organization: organization || null,
    rating,
    page,
    pageSize: ADMIN_FEEDBACK_PAGE_SIZE,
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-[65ch] flex-col gap-1">
        <h2 className="text-h2">{t("title")}</h2>
      </div>

      <form
        method="get"
        aria-label={t("filtersLabel")}
        className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:p-5"
      >
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem_auto] sm:items-end">
          <div className="flex flex-col gap-2">
            <Label htmlFor="feedbackOrganization">
              {t("organizationLabel")}
            </Label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="feedbackOrganization"
                name="organization"
                defaultValue={organization}
                className="pl-9"
                placeholder={t("organizationPlaceholder")}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {t("organizationHint")}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="feedbackRating">{tFeedback("overallLabel")}</Label>
            <Select
              id="feedbackRating"
              name="rating"
              defaultValue={rating ? String(rating) : ""}
            >
              <option value="">{t("allRatings")}</option>
              {RATING_VALUES.map((value) => (
                <option key={value} value={value}>
                  {tFeedback("ratingOption", { value })}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-wrap gap-2 sm:pb-0.5">
            <button type="submit" className={buttonVariants({ size: "sm" })}>
              {t("apply")}
            </button>
            <Link
              href="/admin/feedback"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {t("clear")}
            </Link>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("readOnlyNote")}
        </p>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <p className="text-sm text-muted-foreground">
          {t("resultCount", { count: feedback.total })}
        </p>
        {feedback.pageCount > 1 ? (
          <p className="text-xs text-muted-foreground">
            {t("pageSummary", {
              page: feedback.page,
              pages: feedback.pageCount,
            })}
          </p>
        ) : null}
      </div>

      {feedback.items.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title={t("empty")}
          description={t("emptyHint")}
        />
      ) : (
        <ul aria-label={t("listLabel")} className="flex flex-col gap-4">
          {feedback.items.map((item) => (
            <li
              key={item.id}
              className="rounded-lg border border-border bg-surface p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="accent">
                    {tFeedback("ratingOption", { value: item.overall })}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {t("recommendation")}
                  </span>
                  {item.wouldRecommend === true ? (
                    <Badge variant="success">
                      {tFeedback("wouldRecommendYes")}
                    </Badge>
                  ) : item.wouldRecommend === false ? (
                    <Badge variant="danger">
                      {tFeedback("wouldRecommendNo")}
                    </Badge>
                  ) : (
                    <Badge variant="neutral">{t("notAnswered")}</Badge>
                  )}
                </div>
                <Link
                  href={`/admin/feedback/${item.id}`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  {t("viewDetail")}
                </Link>
              </div>

              <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
                <div className="flex min-w-0 flex-wrap items-baseline gap-2">
                  <dt className="text-muted-foreground">{t("author")}</dt>
                  <dd className="font-medium">
                    {item.authorOrganization.name}
                  </dd>
                </div>
                <div className="flex min-w-0 flex-wrap items-baseline gap-2">
                  <dt className="text-muted-foreground">{t("subject")}</dt>
                  <dd className="font-medium">
                    {item.subjectOrganization.name}
                  </dd>
                </div>
              </dl>

              <p className="mt-1 text-xs text-muted-foreground">
                {t("submittedAt")}{" "}
                {format.dateTime(item.createdAt, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </p>

              <div className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-[minmax(0,1fr)_18rem]">
                <div className="min-w-0">
                  <p className="label-tech">{tFeedback("commentLabel")}</p>
                  {item.comment ? (
                    <blockquote className="mt-1 border-l-2 border-accent pl-3 text-sm leading-relaxed break-words whitespace-pre-wrap text-foreground">
                      {item.comment}
                    </blockquote>
                  ) : (
                    <p className="mt-1 text-sm text-muted-foreground">
                      {t("noComment")}
                    </p>
                  )}
                </div>
                <div className="flex min-w-0 flex-col gap-3">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                    <RatingRow
                      label={tFeedback("overallLabel")}
                      value={item.overall}
                    />
                    <RatingRow
                      label={tFeedback("communicationLabel")}
                      value={item.communication}
                    />
                    <RatingRow
                      label={tFeedback("qualityLabel")}
                      value={item.quality}
                    />
                    <RatingRow
                      label={tFeedback("timelinessLabel")}
                      value={item.timeliness}
                    />
                  </dl>
                  <p className="font-mono text-xs break-all text-muted-foreground">
                    {t("introductionId")}: {item.introductionId}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {feedback.pageCount > 1 ? (
        <nav
          aria-label={t("paginationLabel")}
          className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"
        >
          {feedback.page > 1 ? (
            <Link
              href={feedbackHref({
                organization,
                rating,
                page: feedback.page - 1,
              })}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ArrowLeft aria-hidden="true" className="size-3.5" />
              {t("previous")}
            </Link>
          ) : (
            <span />
          )}
          <p className="text-xs text-muted-foreground">
            {t("pageSummary", {
              page: feedback.page,
              pages: feedback.pageCount,
            })}
          </p>
          {feedback.page < feedback.pageCount ? (
            <Link
              href={feedbackHref({
                organization,
                rating,
                page: feedback.page + 1,
              })}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {t("next")}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}

function RatingRow({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-border/60 pb-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value ?? "—"}</dd>
    </div>
  );
}

type FeedbackHrefArgs = {
  organization?: string;
  rating?: number | null;
  page?: number;
};

function feedbackHref({ organization, rating, page }: FeedbackHrefArgs) {
  const params = new URLSearchParams();

  if (organization) {
    params.set("organization", organization);
  }

  if (rating) {
    params.set("rating", String(rating));
  }

  if (page && page > 1) {
    params.set("page", String(page));
  }

  const query = params.toString();

  return query ? `/admin/feedback?${query}` : "/admin/feedback";
}

function readParam(value: string | string[] | undefined): string {
  if (typeof value === "string") {
    return value;
  }

  return Array.isArray(value) ? (value[0] ?? "") : "";
}

function parseRating(value: string | string[] | undefined): number | null {
  const parsed = Number(readParam(value));

  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 5 ? parsed : null;
}

function parsePage(value: string | string[] | undefined): number {
  const parsed = Number(readParam(value));

  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}
