import { TRPCError } from "@trpc/server";
import {
  Building2,
  ClipboardList,
  GitCompareArrows,
  Handshake,
  PackageOpen,
} from "lucide-react";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";
import { requirePlatformAdmin } from "@/server/auth/platform-admin";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Admin.overview" });

  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

const statusVariant = {
  DRAFT: "neutral",
  ACTIVE: "success",
  PAUSED: "warning",
  ARCHIVED: "outline",
} as const;

export default async function AdminOverviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await requirePlatformAdmin(locale);
  const t = await getTranslations("Admin.overview");
  const statusT = await getTranslations("Listings");
  const format = await getFormatter();
  const caller = await createCaller();

  let overview: Awaited<ReturnType<typeof caller.admin.overview>>;

  try {
    overview = await caller.admin.overview();
  } catch (error) {
    if (error instanceof TRPCError && error.code === "FORBIDDEN") {
      notFound();
    }

    throw error;
  }

  const stats = [
    {
      key: "organizations" as const,
      value: overview.organizations,
      icon: Building2,
      detail: null,
    },
    {
      key: "offers" as const,
      value: overview.offers,
      icon: PackageOpen,
      detail: t("activeCount", { count: overview.activeOffers }),
    },
    {
      key: "needs" as const,
      value: overview.needs,
      icon: ClipboardList,
      detail: t("activeCount", { count: overview.activeNeeds }),
    },
    {
      key: "matches" as const,
      value: overview.matches,
      icon: GitCompareArrows,
      detail: null,
    },
  ];

  const statusKey = (status: string) =>
    status in statusVariant
      ? (statusVariant[status as keyof typeof statusVariant] ?? "neutral")
      : "neutral";
  const statusLabel = (status: string) =>
    ["DRAFT", "ACTIVE", "PAUSED", "ARCHIVED"].includes(status)
      ? statusT(
          status.toLowerCase() as "draft" | "active" | "paused" | "archived",
        )
      : status;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex max-w-[60ch] flex-col gap-1">
          <h2 className="text-h2">{t("title")}</h2>
          <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/moderation"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {t("openModeration")}
          </Link>
          <Link
            href="/admin/categories"
            className={buttonVariants({ size: "sm" })}
          >
            {t("openCategories")}
          </Link>
        </div>
      </div>

      <dl className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.key}
              className="flex flex-col gap-4 bg-surface p-5 sm:p-6"
            >
              <div className="flex items-center justify-between gap-2">
                <dt className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                  {t(`stats.${stat.key}`)}
                </dt>
                <Icon
                  aria-hidden="true"
                  className="size-4 text-muted-foreground"
                  strokeWidth={1.75}
                />
              </div>
              <dd className="font-heading text-4xl leading-none font-semibold tabular-nums">
                {stat.value}
              </dd>
              <div className="flex flex-col gap-2">
                <span
                  aria-hidden="true"
                  className={
                    stat.key === "matches"
                      ? "h-0.5 w-6 bg-accent"
                      : "h-px w-6 bg-border-strong"
                  }
                />
                {stat.detail ? (
                  <p className="text-xs text-muted-foreground">{stat.detail}</p>
                ) : null}
              </div>
            </div>
          );
        })}
      </dl>

      <div className="grid gap-10 xl:grid-cols-2 xl:gap-8">
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
            <h3 className="text-h3">{t("recentListings")}</h3>
          </div>
          {overview.recentListings.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {overview.recentListings.map((listing) => (
                <li
                  key={`${listing.kind}-${listing.id}`}
                  className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{t(`kind.${listing.kind}`)}</Badge>
                    <span className="font-medium">{listing.title}</span>
                    <Badge variant={statusKey(listing.status)}>
                      {statusLabel(listing.status)}
                    </Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {listing.organization.name} · {listing.category.name} ·{" "}
                    {format.dateTime(listing.createdAt, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
          <h3 className="border-b border-border pb-3 text-h3">
            {t("recentModeration")}
          </h3>
          {overview.recentModeration.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {overview.recentModeration.map((action) => (
                <li
                  key={action.id}
                  className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="warning">
                      {t(`kind.${action.entityKind.toLowerCase()}`)}
                    </Badge>
                    <span className="text-sm font-medium">
                      {action.adminEmail}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {action.reason}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {format.dateTime(action.createdAt, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
        <div className="flex items-center gap-3">
          <Handshake
            aria-hidden="true"
            className="size-4 text-muted-foreground"
            strokeWidth={1.75}
          />
          <p className="max-w-[70ch] text-sm text-muted-foreground">
            {t("quotaNote")}
          </p>
        </div>
        <Link
          href="/admin/moderation"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          {t("openModeration")}
        </Link>
      </div>
    </div>
  );
}
