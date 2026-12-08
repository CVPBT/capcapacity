import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { requirePlatformAdmin } from "@/server/auth/platform-admin";
import { getPrisma } from "@/server/db/client";
import {
  type AdminFeedbackOrganization,
  getFeedbackForAdmin,
} from "@/server/modules/feedback/service";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

export const instant = false;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Admin.feedback" });

  return {
    title: t("detailMetaTitle"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminFeedbackDetailPage({ params }: Props) {
  const { locale, id } = await params;
  await requirePlatformAdmin(locale);
  const t = await getTranslations("Admin.feedback");
  const tFeedback = await getTranslations("Feedback.dialog");
  const format = await getFormatter();

  const feedback = await getFeedbackForAdmin(getPrisma(), id);

  if (!feedback) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div className="flex max-w-[65ch] flex-col gap-1">
          <h2 className="text-h2">{t("detailTitle")}</h2>
        </div>
        <Link
          href="/admin/feedback"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ArrowLeft aria-hidden="true" className="size-3.5" />
          {t("backToList")}
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="accent">
          {tFeedback("ratingOption", { value: feedback.overall })}
        </Badge>
        <span className="text-xs text-muted-foreground">
          {t("recommendation")}
        </span>
        {feedback.wouldRecommend === true ? (
          <Badge variant="success">{tFeedback("wouldRecommendYes")}</Badge>
        ) : feedback.wouldRecommend === false ? (
          <Badge variant="danger">{tFeedback("wouldRecommendNo")}</Badge>
        ) : (
          <Badge variant="neutral">{t("notAnswered")}</Badge>
        )}
      </div>

      <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:p-5">
        <h3 className="text-h3">{t("partiesTitle")}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Party
            label={t("author")}
            organization={feedback.authorOrganization}
          />
          <Party
            label={t("subject")}
            organization={feedback.subjectOrganization}
          />
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:p-5">
        <h3 className="text-h3">{t("ratingsTitle")}</h3>
        <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <DetailRating
            label={tFeedback("overallLabel")}
            value={feedback.overall}
          />
          <DetailRating
            label={tFeedback("communicationLabel")}
            value={feedback.communication}
          />
          <DetailRating
            label={tFeedback("qualityLabel")}
            value={feedback.quality}
          />
          <DetailRating
            label={tFeedback("timelinessLabel")}
            value={feedback.timeliness}
          />
        </dl>
      </section>

      <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-col gap-1">
          <h3 className="text-h3">{tFeedback("commentLabel")}</h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t("privateNote")}
          </p>
        </div>
        {feedback.comment ? (
          <blockquote className="border-l-2 border-accent pl-3 text-sm leading-relaxed break-words whitespace-pre-wrap text-foreground">
            {feedback.comment}
          </blockquote>
        ) : (
          <p className="text-sm text-muted-foreground">{t("noComment")}</p>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:p-5">
        <h3 className="text-h3">{t("metadataTitle")}</h3>
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
              {t("feedbackId")}
            </dt>
            <dd className="font-mono text-xs break-all">{feedback.id}</dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
              {t("introductionId")}
            </dt>
            <dd className="font-mono text-xs break-all">
              {feedback.introductionId}
            </dd>
          </div>
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
              {t("submittedAt")}
            </dt>
            <dd>
              {format.dateTime(feedback.createdAt, {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

function Party({
  label,
  organization,
}: {
  label: string;
  organization: AdminFeedbackOrganization;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-md border border-border bg-surface-subtle p-3">
      <p className="label-tech">{label}</p>
      <p className="font-medium">{organization.name}</p>
      <p className="font-mono text-xs break-all text-muted-foreground">
        {organization.slug}
      </p>
    </div>
  );
}

function DetailRating({
  label,
  value,
}: {
  label: string;
  value: number | null;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 rounded-md border border-border bg-surface-subtle px-3 py-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="font-heading text-lg font-semibold tabular-nums">
        {value ?? "—"}
      </dd>
    </div>
  );
}
