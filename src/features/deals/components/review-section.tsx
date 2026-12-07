"use client";

import { cn } from "cn";
import { Lock, Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DealDialog } from "@/features/deals/components/deal-dialog";
import { type ActionResult, actionError } from "@/features/deals/errors";
import { formatDate } from "@/features/deals/format";
import type {
  DealStatus,
  OrganizationSummary,
  Review,
} from "@/features/deals/types";

type Props = {
  reviews: Review[];
  dealStatus: DealStatus;
  viewerOrganization: OrganizationSummary;
  counterpartOrganization: OrganizationSummary;
  onSubmit: (
    rating: Review["rating"],
    comment: string,
  ) => Promise<ActionResult>;
};

const RATINGS = [1, 2, 3, 4, 5] as const;

function ReviewSection({
  reviews,
  dealStatus,
  viewerOrganization,
  counterpartOrganization,
  onSubmit,
}: Props) {
  const t = useTranslations("Deals.deal.reviews");
  const tCommon = useTranslations("Deals.common");
  const tDeals = useTranslations("Deals");
  const locale = useLocale();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const firstRatingRef = useRef<HTMLInputElement>(null);
  const formId = useId();
  const ratingName = useId();
  const ratingErrorId = useId();
  const commentId = useId();
  const commentErrorId = useId();

  const viewerReviewed = reviews.some(
    (review) => review.authorOrganization.id === viewerOrganization.id,
  );
  const counterpartReviewed = reviews.some(
    (review) => review.authorOrganization.id === counterpartOrganization.id,
  );

  function close() {
    setRatingError(null);
    setCommentError(null);
    setSubmitError(null);
    setOpen(false);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = comment.trim();
    const nextRatingError =
      rating >= 1 && rating <= 5 ? null : t("ratingRequired");
    const nextCommentError = trimmed ? null : t("commentRequired");

    setRatingError(nextRatingError);
    setCommentError(nextCommentError);

    if (nextRatingError || nextCommentError) {
      return;
    }

    setPending(true);
    setSubmitError(null);

    try {
      const result = await onSubmit(rating as Review["rating"], trimmed);

      if (!result.ok) {
        setSubmitError(result.message);
        return;
      }

      setRating(0);
      setComment("");
      setRatingError(null);
      setCommentError(null);
      setOpen(false);
    } catch (error) {
      setSubmitError(actionError(error, tDeals).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="flex max-w-[60ch] flex-col gap-1">
          <h2 id={titleId} className="text-h3">
            {t("title")}
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t("description")}
          </p>
        </div>
        {reviews.length > 0 ? (
          <p className="text-sm font-medium text-foreground tabular-nums">
            {t("count", { count: reviews.length })}
          </p>
        ) : null}
      </div>

      <div className="pt-4">
        {reviews.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border-strong bg-surface-subtle p-4">
            <p className="flex items-center gap-2 text-sm font-medium text-foreground">
              {dealStatus === "completed" ? (
                <Star aria-hidden="true" className="size-4 text-warning" />
              ) : (
                <Lock aria-hidden="true" className="size-4" />
              )}
              {dealStatus === "completed" ? t("empty") : t("locked")}
            </p>
            {dealStatus === "completed" ? (
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {t("emptyCompleted")}
              </p>
            ) : null}
          </div>
        ) : (
          <ul className="flex flex-col">
            {reviews.map((review) => (
              <li
                key={review.id}
                className="border-t border-border py-4 first:border-t-0 first:pt-0 last:pb-0"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="text-sm font-semibold text-foreground">
                    {review.authorOrganization.name}
                  </span>
                  <Badge variant="outline">{tCommon(review.role)}</Badge>
                  <span
                    role="img"
                    aria-label={t("ratingValue", { rating: review.rating })}
                    className="inline-flex items-center gap-0.5"
                  >
                    {RATINGS.map((value) => (
                      <Star
                        key={value}
                        aria-hidden="true"
                        className={cn(
                          "size-3.5",
                          value <= review.rating
                            ? "fill-warning text-warning"
                            : "text-border-strong",
                        )}
                      />
                    ))}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t("by", { organization: review.authorOrganization.name })}
                  {" · "}
                  {t("publishedOn", {
                    date: formatDate(review.publishedAt, locale),
                  })}
                </p>
                <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-foreground">
                  {review.comment}
                </p>
                {review.reply ? (
                  <div className="mt-3 border-l-2 border-accent bg-surface-subtle p-3">
                    <p className="text-xs font-semibold text-foreground">
                      {t("replyLabel", {
                        organization: review.reply.authorOrganization.name,
                      })}
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {review.reply.comment}
                    </p>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {dealStatus === "completed" ? (
          <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4">
            {viewerReviewed ? (
              <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">
                  {t("alreadyReviewed")}
                </p>
                {!counterpartReviewed ? <p>{t("waiting")}</p> : null}
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                className="w-fit"
                onClick={() => {
                  setSubmitError(null);
                  setOpen(true);
                }}
              >
                <Star aria-hidden="true" />
                {t("leave")}
              </Button>
            )}
          </div>
        ) : null}
      </div>

      <DealDialog
        open={open}
        onClose={close}
        title={t("dialogTitle")}
        description={t("dialogDescription")}
        initialFocusRef={firstRatingRef}
        footer={
          <>
            <Button type="button" variant="outline" onClick={close}>
              {t("cancel")}
            </Button>
            <Button type="submit" form={formId} disabled={pending}>
              {t("submit")}
            </Button>
          </>
        }
      >
        <form
          id={formId}
          noValidate
          onSubmit={handleSubmit}
          className="flex flex-col gap-5"
        >
          <fieldset aria-describedby={ratingError ? ratingErrorId : undefined}>
            <legend className="label-tech">{t("ratingLabel")}</legend>
            <div className="mt-2 flex items-center gap-1">
              {RATINGS.map((value) => (
                <label key={value} className="cursor-pointer rounded-sm p-0.5">
                  <input
                    ref={value === 1 ? firstRatingRef : undefined}
                    type="radio"
                    name={ratingName}
                    value={value}
                    checked={rating === value}
                    onChange={() => {
                      setRating(value);
                      setRatingError(null);
                    }}
                    className="peer sr-only"
                  />
                  <Star
                    aria-hidden="true"
                    className={cn(
                      "size-6 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring/50",
                      value <= rating
                        ? "fill-warning text-warning"
                        : "text-border-strong",
                    )}
                  />
                  <span className="sr-only">
                    {t("ratingValue", { rating: value })}
                  </span>
                </label>
              ))}
            </div>
            {ratingError ? (
              <p
                id={ratingErrorId}
                role="alert"
                className="mt-1 text-xs text-danger"
              >
                {ratingError}
              </p>
            ) : null}
          </fieldset>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={commentId} className="label-tech">
              {t("commentLabel")}
            </label>
            <Textarea
              id={commentId}
              value={comment}
              onChange={(event) => {
                setComment(event.target.value);
                if (commentError) {
                  setCommentError(null);
                }
              }}
              placeholder={t("commentPlaceholder")}
              maxLength={2000}
              aria-required="true"
              aria-invalid={Boolean(commentError)}
              aria-describedby={commentError ? commentErrorId : undefined}
              className="min-h-28"
            />
            {commentError ? (
              <p
                id={commentErrorId}
                role="alert"
                className="text-xs text-danger"
              >
                {commentError}
              </p>
            ) : null}
          </div>

          {submitError ? (
            <p role="alert" className="text-sm text-danger">
              {submitError}
            </p>
          ) : null}
        </form>
      </DealDialog>
    </section>
  );
}

export { ReviewSection };
