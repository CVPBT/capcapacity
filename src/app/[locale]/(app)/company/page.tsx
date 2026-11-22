import {
  ArrowUpRight,
  Building2,
  FileText,
  Plus,
  Radar,
  Settings,
  Users,
} from "lucide-react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ActivateCompany from "@/features/company/components/activate-company";
import { ListingStatusBadge } from "@/features/listings/components/listing-status-badge";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";
import { auth } from "@/server/auth";
import { requireSession } from "@/server/auth/session";

type Props = {
  params: Promise<{ locale: string }>;
};

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function scoreVariant(score: number) {
  if (score >= 0.75) return "success" as const;
  if (score >= 0.45) return "warning" as const;
  return "neutral" as const;
}

export default async function CompanyDashboardPage({ params }: Props) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent params={params} />
    </Suspense>
  );
}

async function DashboardContent({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations("Company");
  const teamT = await getTranslations("Team");
  const session = await requireSession(locale);

  if (!session.session.activeOrganizationId) {
    const organizations = await auth.api.listOrganizations({
      headers: await headers(),
    });

    if (!organizations || organizations.length === 0) {
      redirect(`/${locale}/onboarding`);
    }

    return <ActivateCompany organizationId={organizations[0].id} />;
  }

  const caller = await createCaller();
  const [profile, offers, needs, matches] = await Promise.all([
    caller.organization.profile(),
    caller.offer.listMine(),
    caller.need.listMine(),
    caller.match.list({ scope: "all" }),
  ]);

  const activeOffers = offers.filter((offer) => offer.status === "ACTIVE");
  const activeNeeds = needs.filter((need) => need.status === "ACTIVE");
  const topMatches = matches.slice(0, 5);
  const completeness =
    (profile.profile?.description ? 40 : 0) +
    (profile.profile?.website ? 25 : 0) +
    (profile.profile?.location ? 20 : 0);
  const roleLabels: Record<string, string> = {
    owner: teamT("roles.owner"),
    admin: teamT("roles.admin"),
    member: teamT("roles.member"),
    viewer: teamT("roles.viewer"),
  };
  const roleLabel = roleLabels[profile.role] ?? profile.role;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="label-tech">{t("dashboard.eyebrow")}</p>
          <h1 className="mt-1 text-h1">{profile.name}</h1>
          <p className="max-w-[60ch] text-sm text-muted-foreground">
            {t("dashboard.subtitle")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{roleLabel}</Badge>
          <Link
            href="/company/profile"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Settings aria-hidden="true" className="size-3.5" />
            {t("dashboard.editProfile")}
          </Link>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={FileText}
          label={t("dashboard.kpiOffers")}
          value={String(activeOffers.length)}
          hint={t("dashboard.kpiOffersHint")}
          href="/company/offers"
        />
        <Kpi
          icon={Building2}
          label={t("dashboard.kpiNeeds")}
          value={String(activeNeeds.length)}
          hint={t("dashboard.kpiNeedsHint")}
          href="/company/needs"
        />
        <Kpi
          icon={Radar}
          label={t("dashboard.kpiMatches")}
          value={String(matches.length)}
          hint={t("dashboard.kpiMatchesHint")}
          href="/matches"
        />
        <Kpi
          icon={Users}
          label={t("dashboard.kpiMembers")}
          value={String(profile.memberCount)}
          hint={t("dashboard.kpiMembersHint")}
          href="/company/team"
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="flex h-full flex-col gap-4 rounded-lg border border-border bg-surface p-5 shadow-xs">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-h3">{t("dashboard.recentMatches")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("dashboard.recentMatchesBody")}
              </p>
            </div>
            <Link
              href="/matches"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {t("dashboard.viewAll")}
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </Link>
          </div>

          {topMatches.length === 0 ? (
            <p className="rounded-md border border-dashed border-border bg-background p-4 text-sm text-muted-foreground">
              {t("dashboard.noMatches")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {topMatches.map((match) => {
                const href =
                  match.counterpart.kind === "offer"
                    ? `/offers/${match.counterpart.id}`
                    : `/needs/${match.counterpart.id}`;

                return (
                  <li
                    key={match.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        <Link href={href} className="hover:text-primary">
                          {match.counterpart.title}
                        </Link>
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {match.counterpart.organization.name} ·{" "}
                        {match.counterpart.category.name}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <Badge variant={scoreVariant(match.compatibilityScore)}>
                        {percent(match.compatibilityScore)}
                      </Badge>
                      <Link
                        href={href}
                        aria-label={t("dashboard.openMatch")}
                        className="text-primary"
                      >
                        <ArrowUpRight aria-hidden="true" className="size-4" />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="mt-auto border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
            {t("dashboard.matchesNote")}
          </p>
        </section>

        <div className="flex flex-col gap-4">
          <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5 shadow-xs">
            <h2 className="text-h3">{t("dashboard.profileTitle")}</h2>
            <p className="text-sm text-muted-foreground">
              {t("dashboard.profileBody")}
            </p>

            <div className="mt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  {t("dashboard.completeness")}
                </span>
                <span className="font-medium">{completeness}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-sm bg-surface-subtle">
                <span
                  className="block h-full bg-success"
                  style={{ width: `${completeness}%` }}
                />
              </div>
            </div>

            <Link
              href="/company/profile"
              className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {t("dashboard.completeProfile")}
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </Link>
          </section>

          <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5 shadow-xs">
            <h2 className="text-h3">{t("dashboard.quickActions")}</h2>

            <div className="flex flex-col gap-2">
              <QuickAction
                href="/company/offers/new"
                icon={Plus}
                label={t("dashboard.newOffer")}
              />
              <QuickAction
                href="/company/needs/new"
                icon={Plus}
                label={t("dashboard.newNeed")}
              />
              <QuickAction
                href="/company/team"
                icon={Users}
                label={t("dashboard.inviteTeam")}
              />
              <QuickAction
                href="/company/profile"
                icon={Settings}
                label={t("dashboard.editProfile")}
              />
            </div>
          </section>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <PublicationList
          title={t("dashboard.yourOffers")}
          href="/company/offers"
          empty={t("dashboard.noOffers")}
          viewAll={t("dashboard.viewAll")}
          items={offers.slice(0, 4).map((offer) => ({
            id: offer.id,
            title: offer.title,
            category: offer.category.name,
            status: offer.status,
          }))}
        />
        <PublicationList
          title={t("dashboard.yourNeeds")}
          href="/company/needs"
          empty={t("dashboard.noNeeds")}
          viewAll={t("dashboard.viewAll")}
          items={needs.slice(0, 4).map((need) => ({
            id: need.id,
            title: need.title,
            category: need.category.name,
            status: need.status,
          }))}
        />
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-hidden="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {["a", "b", "c", "d"].map((key) => (
          <Skeleton key={key} className="h-28 w-full" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-80 w-full" />
        <div className="flex flex-col gap-4">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      </div>
    </div>
  );
}

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
  href,
}: {
  icon: typeof FileText;
  label: string;
  value: string;
  hint: string;
  href?: string;
}) {
  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="grid size-8 place-items-center rounded-sm bg-surface-subtle text-muted-foreground">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        {href ? (
          <ArrowUpRight
            aria-hidden="true"
            className="size-4 text-muted-foreground transition-colors group-hover:text-primary"
          />
        ) : null}
      </div>
      <div className="mt-3">
        <p className="font-heading text-2xl leading-none font-semibold">
          {value}
        </p>
        <p className="mt-1 text-sm font-medium">{label}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
      </div>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="group flex flex-col rounded-lg border border-border bg-surface p-4 shadow-xs transition-colors hover:border-border-strong"
      >
        {content}
      </Link>
    );
  }

  return (
    <div className="flex flex-col rounded-lg border border-border bg-surface p-4 shadow-xs">
      {content}
    </div>
  );
}

function QuickAction({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: typeof Plus;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm font-medium transition-colors hover:border-primary/35 hover:bg-surface-subtle"
    >
      <Icon aria-hidden="true" className="size-3.5 text-muted-foreground" />
      {label}
    </Link>
  );
}

function PublicationList({
  title,
  href,
  empty,
  viewAll,
  items,
}: {
  title: string;
  href: string;
  empty: string;
  viewAll: string;
  items: Array<{
    id: string;
    title: string;
    category: string;
    status: string;
  }>;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5 shadow-xs">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-h3">{title}</h2>
        <Link
          href={href}
          className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {viewAll}
          <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>

      {items.length === 0 ? (
        <p className="rounded-md border border-dashed border-border bg-background p-4 text-sm text-muted-foreground">
          {empty}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{item.title}</p>
                <p className="text-xs text-muted-foreground">{item.category}</p>
              </div>
              <ListingStatusBadge status={item.status} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
