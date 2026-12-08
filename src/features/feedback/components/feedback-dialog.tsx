"use client";

import { cn } from "cn";
import { MessageSquarePlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DealDialog } from "@/features/deals/components/deal-dialog";
import { actionError } from "@/features/deals/errors";
import { trpc } from "@/lib/trpc/react";

type Props = {
  introductionId: string;
  counterpartName: string;
  onSubmitted: () => void;
};

type DimensionKey = "communication" | "quality" | "timeliness";

const DIMENSIONS: { key: DimensionKey; labelKey: string }[] = [
  { key: "communication", labelKey: "dialog.communicationLabel" },
  { key: "quality", labelKey: "dialog.qualityLabel" },
  { key: "timeliness", labelKey: "dialog.timelinessLabel" },
];

function RatingScale(args: {
  name: string;
  legend: string;
  hint?: string;
  value: number | null;
  onChange: (value: number | null) => void;
  required?: boolean;
  error?: string | null;
  errorId?: string;
  firstInputRef?: React.RefObject<HTMLInputElement | null>;
}) {
  const {
    name,
    legend,
    hint,
    value,
    onChange,
    required,
    error,
    errorId,
    firstInputRef,
  } = args;
  const t = useTranslations("Feedback");
  const hintId = useId();
  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") ||
    undefined;

  return (
    <fieldset
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
    >
      <legend className="text-sm font-medium text-foreground">
        {legend}
        {required ? (
          <span aria-hidden="true" className="text-danger">
            {" "}
            *
          </span>
        ) : (
          <span className="font-normal text-muted-foreground">
            {" "}
            ({t("dialog.optional")})
          </span>
        )}
      </legend>
      {hint ? (
        <p id={hintId} className="mt-0.5 text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {[1, 2, 3, 4, 5].map((rating) => (
          <label key={rating} className="cursor-pointer">
            <input
              ref={rating === 1 ? firstInputRef : undefined}
              type="radio"
              name={name}
              value={rating}
              checked={value === rating}
              onChange={() => onChange(rating)}
              aria-label={t("dialog.ratingOption", { value: rating })}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              className={cn(
                "grid size-9 place-items-center rounded-md border border-border bg-surface text-sm font-medium tabular-nums transition-colors",
                "peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground",
                "peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/35 peer-focus-visible:outline-none",
              )}
            >
              {rating}
            </span>
          </label>
        ))}
        {!required && value !== null ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange(null)}
          >
            {t("dialog.clearRating")}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/**
 * Formulário de feedback pós-contacto. A avaliação é anónima: o comentário é
 * privado e nunca é devolvido nas leituras públicas.
 */
function FeedbackDialog({
  introductionId,
  counterpartName,
  onSubmitted,
}: Props) {
  const t = useTranslations("Feedback");
  const [open, setOpen] = useState(false);
  const [overall, setOverall] = useState<number | null>(null);
  const [communication, setCommunication] = useState<number | null>(null);
  const [quality, setQuality] = useState<number | null>(null);
  const [timeliness, setTimeliness] = useState<number | null>(null);
  const [wouldRecommend, setWouldRecommend] = useState<boolean | null>(null);
  const [comment, setComment] = useState("");
  const [overallError, setOverallError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const overallRef = useRef<HTMLInputElement>(null);
  const formId = useId();
  const overallErrorId = useId();
  const commentId = useId();
  const commentHintId = useId();
  const submitMutation = trpc.feedback.submit.useMutation();

  function reset() {
    setOverall(null);
    setCommunication(null);
    setQuality(null);
    setTimeliness(null);
    setWouldRecommend(null);
    setComment("");
    setOverallError(null);
    setSubmitError(null);
  }

  function close() {
    reset();
    setOpen(false);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (overall === null) {
      setOverallError(t("dialog.overallRequired"));
      overallRef.current?.focus();
      return;
    }

    setOverallError(null);
    setSubmitError(null);

    try {
      await submitMutation.mutateAsync({
        introductionId,
        overall,
        ...(communication !== null ? { communication } : {}),
        ...(quality !== null ? { quality } : {}),
        ...(timeliness !== null ? { timeliness } : {}),
        ...(wouldRecommend !== null ? { wouldRecommend } : {}),
        ...(comment.trim() ? { comment: comment.trim() } : {}),
      });

      onSubmitted();
      close();
    } catch (error) {
      setSubmitError(actionError(error, t).message);
    }
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="w-full"
        aria-label={t("card.leaveLabel", { organization: counterpartName })}
        onClick={() => setOpen(true)}
      >
        <MessageSquarePlus aria-hidden="true" />
        {t("card.leave")}
      </Button>

      <DealDialog
        open={open}
        onClose={close}
        title={t("dialog.title")}
        description={t("dialog.description", {
          organization: counterpartName,
        })}
        size="lg"
        initialFocusRef={overallRef}
        footer={
          <>
            <Button type="button" variant="outline" onClick={close}>
              {t("dialog.cancel")}
            </Button>
            <Button
              type="submit"
              form={formId}
              disabled={submitMutation.isPending}
            >
              {submitMutation.isPending
                ? t("dialog.submitting")
                : t("dialog.submit")}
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
          <div>
            <RatingScale
              name="overall"
              legend={t("dialog.overallLabel")}
              value={overall}
              onChange={(value) => {
                setOverall(value);
                if (overallError) {
                  setOverallError(null);
                }
              }}
              required
              error={overallError}
              errorId={overallErrorId}
              firstInputRef={overallRef}
            />
          </div>

          <div className="flex flex-col gap-4 border-t border-border pt-4">
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t("dialog.dimensionsHint")}
            </p>
            {DIMENSIONS.map((dimension) => (
              <RatingScale
                key={dimension.key}
                name={dimension.key}
                legend={t(dimension.labelKey)}
                value={
                  dimension.key === "communication"
                    ? communication
                    : dimension.key === "quality"
                      ? quality
                      : timeliness
                }
                onChange={
                  dimension.key === "communication"
                    ? setCommunication
                    : dimension.key === "quality"
                      ? setQuality
                      : setTimeliness
                }
              />
            ))}
          </div>

          <fieldset className="border-t border-border pt-4">
            <legend className="text-sm font-medium text-foreground">
              {t("dialog.wouldRecommendLabel")}
              <span className="font-normal text-muted-foreground">
                {" "}
                ({t("dialog.optional")})
              </span>
            </legend>
            <div className="mt-2 flex flex-wrap gap-4">
              {(
                [
                  { value: true, labelKey: "dialog.wouldRecommendYes" },
                  { value: false, labelKey: "dialog.wouldRecommendNo" },
                  { value: null, labelKey: "dialog.wouldRecommendUndisclosed" },
                ] as const
              ).map((option) => (
                <label
                  key={String(option.value)}
                  className="flex items-center gap-2 text-sm text-foreground"
                >
                  <input
                    type="radio"
                    name="wouldRecommend"
                    checked={wouldRecommend === option.value}
                    onChange={() => setWouldRecommend(option.value)}
                    className="size-4 accent-primary"
                  />
                  {t(option.labelKey)}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-col gap-1.5 border-t border-border pt-4">
            <label htmlFor={commentId} className="text-sm font-medium">
              {t("dialog.commentLabel")}
            </label>
            <Textarea
              id={commentId}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              maxLength={1000}
              aria-describedby={commentHintId}
              placeholder={t("dialog.commentPlaceholder")}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p
                id={commentHintId}
                className="text-xs leading-relaxed text-muted-foreground"
              >
                {t("dialog.commentHint")}
              </p>
              <p className="text-xs tabular-nums text-muted-foreground">
                {t("dialog.commentCounter", { count: comment.length })}
              </p>
            </div>
          </div>

          {submitError ? (
            <p role="alert" className="text-sm text-danger">
              {submitError}
            </p>
          ) : null}
        </form>
      </DealDialog>
    </>
  );
}

export { FeedbackDialog };
