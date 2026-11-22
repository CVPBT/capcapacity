import { TRPCError } from "@trpc/server";
import {
  Building2,
  ClipboardList,
  GitCompareArrows,
  Handshake,
  PackageOpen,
  Unlock,
} from "lucide-react";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
    {
      key: "contactUnlocks" as const,
      value: overview.contactUnlocks,
      icon: Unlock,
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
          <h2 className="text-h3">{t("title")}</h2>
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

      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <Card key={stat.key} size="sm">
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-xs font-medium text-muted-foreground">
                    {t(`stats.${stat.key}`)}
                  </dt>
                  <Icon
                    aria-hidden="true"
                    className="size-4 text-muted-foreground"
                    strokeWidth={1.75}
                  />
                </div>
                <dd className="font-heading text-2xl font-semibold tabular-nums">
                  {stat.value}
                </dd>
                {stat.detail ? (
                  <p className="text-xs text-muted-foreground">{stat.detail}</p>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </dl>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("recentListings")}</CardTitle>
          </CardHeader>
          <CardContent>
            {overview.recentListings.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("empty")}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {overview.recentListings.map((listing) => (
                  <li
                    key={`${listing.kind}-${listing.id}`}
                    className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">
                        {t(`kind.${listing.kind}`)}
                      </Badge>
                      <span className="font-medium">{listing.title}</span>
                      <Badge variant={statusKey(listing.status)}>
                        {statusLabel(listing.status)}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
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
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("recentModeration")}</CardTitle>
          </CardHeader>
          <CardContent>
            {overview.recentModeration.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("empty")}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {overview.recentModeration.map((action) => (
                  <li
                    key={action.id}
                    className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0"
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
          </CardContent>
        </Card>
      </div>

      <Card size="sm" className="bg-surface-subtle/50">
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Handshake
              aria-hidden="true"
              className="size-4 text-muted-foreground"
              strokeWidth={1.75}
            />
            <p className="text-sm text-muted-foreground">{t("quotaNote")}</p>
          </div>
          <Link
            href="/admin/moderation"
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            {t("openModeration")}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
