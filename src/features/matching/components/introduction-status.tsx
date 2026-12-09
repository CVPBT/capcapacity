import { cn } from "cn";
import { ArrowRight, CircleCheck, CircleX, Clock3 } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { MatchIntroduction } from "../types";

type Introduction = MatchIntroduction;

function useIntroductionCopy(introduction: MatchIntroduction) {
  const t = useTranslations("Deals.matchStatus");
  const isAccepted = introduction.status === "ACCEPTED";
  const isNegative =
    introduction.status === "DECLINED" ||
    introduction.status === "EXPIRED" ||
    introduction.status === "CANCELLED";
  const title =
    introduction.status === "REQUESTED"
      ? introduction.direction === "outgoing"
        ? t("requestedOut")
        : t("requestedIn")
      : introduction.status === "ACCEPTED"
        ? t("accepted")
        : introduction.status === "DECLINED"
          ? t("declined")
          : introduction.status === "CANCELLED"
            ? t("cancelled")
            : t("expired");
  const body =
    introduction.status === "REQUESTED"
      ? introduction.direction === "outgoing"
        ? t("requestedOutBody")
        : t("requestedInBody")
      : introduction.status === "ACCEPTED"
        ? t("acceptedBody")
        : introduction.status === "DECLINED"
          ? t("declinedBody")
          : introduction.status === "CANCELLED"
            ? t("cancelledBody")
            : t("expiredBody");

  return { t, title, body, isAccepted, isNegative };
}

function IntroductionStatusLine({
  introduction,
}: {
  introduction: Introduction;
}) {
  const { t, title, isAccepted, isNegative } =
    useIntroductionCopy(introduction);

  return (
    <Link
      href="/company/deals"
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium underline-offset-4 hover:underline",
        isAccepted
          ? "text-success"
          : isNegative
            ? "text-muted-foreground"
            : "text-warning",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          isAccepted
            ? "bg-success"
            : isNegative
              ? "bg-border-strong"
              : "bg-warning",
        )}
      />
      {title}
      <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="sr-only">. {t("viewRequest")}</span>
    </Link>
  );
}

function IntroductionStatusBanner({
  introduction,
}: {
  introduction: Introduction;
}) {
  const { t, title, body, isAccepted, isNegative } =
    useIntroductionCopy(introduction);

  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-b px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6",
        isAccepted
          ? "border-success/25 bg-success-subtle"
          : isNegative
            ? "border-border bg-surface-subtle"
            : "border-warning/25 bg-warning-subtle",
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-md",
            isAccepted
              ? "bg-success/10 text-success"
              : isNegative
                ? "bg-surface text-muted-foreground"
                : "bg-warning/10 text-warning",
          )}
        >
          {isAccepted ? (
            <CircleCheck aria-hidden="true" className="size-4.5" />
          ) : isNegative ? (
            <CircleX aria-hidden="true" className="size-4.5" />
          ) : (
            <Clock3 aria-hidden="true" className="size-4.5" />
          )}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {body}
          </p>
        </div>
      </div>

      <Link
        href="/company/deals"
        className={buttonVariants({
          variant: isAccepted ? "default" : "outline",
          size: "sm",
          className: "shrink-0",
        })}
      >
        {t("viewRequest")}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );
}

export { IntroductionStatusBanner, IntroductionStatusLine };
