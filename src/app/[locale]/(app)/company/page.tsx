import {
  ArrowUpRight,
  Building2,
  FileText,
  Radar,
  Settings,
  Users,
} from "lucide-react";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ActivateCompany from "@/features/company/components/activate-company";
import { ContractGate } from "@/features/contracts/components/contract-gate";
import { CompanyReputationPanel } from "@/features/feedback/components/company-reputation";
import { ListingReputation } from "@/features/listings/components/listing-reputation";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";
import { auth } from "@/server/auth";
import { redirectWithoutOrganization } from "@/server/auth/redirects";
import { requireSession } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import { hasActiveContract } from "@/server/modules/contracts/service";

type Props = {
  params: Promise<{ locale: string }>;
};

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function scoreVariant(score: number) {
  if (score >= 0.75) return "accent" as const;
  if (score >= 0.45) return "outline" as const;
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
      redirectWithoutOrganization(locale, session.user.email);
    }

    return <ActivateCompany organizationId={organizations[0].id} />;
  }

  const caller = await createCaller();
  const organizationId = session.session.activeOrganizationId;
  const hasContract = await hasActiveContract(getPrisma(), organizationId);
  const [profile, offers, needs, reputation] = await Promise.all([
    caller.organization.profile(),
    caller.offer.listMine(),
    caller.need.listMine(),
    caller.feedback.companySummary({ organizationId }),
  ]);
  // O dashboard continua acessível sem contrato; só os matches ficam
  // bloqueados. Nunca deixar o CONTRACT_REQUIRED rebentar a página.
  const matches: Awaited<ReturnType<typeof caller.match.list>> = hasContract
    ? await caller.match.list({ scope: "all" })
    : [];

  const activeOffers = offers.filter((offer) => offer.status === "ACTIVE");
  const activeNeeds = needs.filter((need) => need.status === "ACTIVE");
  const topMatches = matches.slice(0, 3);
  const roleLabels: Record<string, string> = {
    owner: teamT("roles.owner"),
    admin: teamT("roles.admin"),
    member: teamT("roles.member"),
    viewer: teamT("roles.viewer"),
  };
  const roleLabel = roleLabels[profile.role] ?? profile.role;

  return (
    <div className="flex flex-col gap-7">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-b border-border pb-5">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-h1 text-balance">{profile.name}</h2>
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

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi
          icon={FileText}
          label={t("dashboard.kpiOffers")}
          value={String(activeOffers.length)}
          href="/company/publications?type=offer"
        />
        <Kpi
          icon={Building2}
          label={t("dashboard.kpiNeeds")}
          value={String(activeNeeds.length)}
          href="/company/publications?type=need"
        />
        <Kpi
          icon={Radar}
          label={t("dashboard.kpiMatches")}
          value={hasContract ? String(matches.length) : "—"}
          href="/matches"
        />
        <Kpi
          icon={Users}
          label={t("dashboard.kpiMembers")}
          value={String(profile.memberCount)}
          href="/company/team"
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(17rem,0.85fr)]">
        <section className="order-2 flex min-w-0 flex-col gap-3 rounded-lg border border-border border-t-2 border-t-primary bg-surface p-5 shadow-xs lg:order-1">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <h2 className="text-h3">{t("dashboard.recentMatches")}</h2>
            <Link
              href="/matches"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {t("dashboard.viewAll")}
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </Link>
          </header>

          {!hasContract ? (
            <ContractGate returnTo="/matches" />
          ) : topMatches.length === 0 ? (
            <div className="flex items-start gap-3 py-4">
              <Radar
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              />
              <p className="max-w-[52ch] text-sm leading-relaxed text-muted-foreground">
                {t("dashboard.noMatches")}
              </p>
            </div>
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
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3.5 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        <Link href={href} className="hover:text-primary">
                          {match.counterpart.title}
                        </Link>
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {match.counterpart.category.name}
                      </p>
                    </div>

                    <span className="flex shrink-0 items-center gap-2">
                      <ListingReputation
                        reputation={match.counterpart.organization.reputation}
                      />
                      <Badge variant={scoreVariant(match.compatibilityScore)}>
                        {percent(match.compatibilityScore)}
                      </Badge>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <CompanyReputationPanel
          reputation={{
            average: reputation.averageOverall,
            count: reputation.count,
            published: reputation.published,
            dimensions: reputation.dimensions,
          }}
          className="order-1 h-full rounded-lg border-t-2 border-t-primary lg:order-2"
          action={
            <Link
              href="/company/reputation"
              className={buttonVariants({
                variant: "outline",
                size: "sm",
                className: "w-full",
              })}
            >
              {t("dashboard.reputationCta")}
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </Link>
          }
        />
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-7" aria-hidden="true">
      <div className="flex items-center justify-between gap-4 border-b border-border pb-5">
        <div className="flex min-w-0 flex-col gap-2">
          <Skeleton className="h-10 w-64 max-w-full" />
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Skeleton className="h-6 w-16" />
          <Skeleton className="h-8 w-24" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {["a", "b", "c", "d"].map((key) => (
          <div
            key={key}
            className="flex flex-col justify-between gap-5 rounded-lg border border-border bg-surface p-4 shadow-xs sm:p-5"
          >
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-12" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(17rem,0.85fr)]">
        <div className="order-2 flex flex-col gap-3 rounded-lg border border-border border-t-2 border-t-primary bg-surface p-5 shadow-xs lg:order-1">
          <div className="flex items-center justify-between gap-4 border-b border-border pb-3">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-4 w-16" />
          </div>
          {["one", "two", "three"].map((key) => (
            <div
              key={key}
              className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-0"
            >
              <div className="flex min-w-0 flex-col gap-2">
                <Skeleton className="h-4 w-64 max-w-full" />
                <Skeleton className="h-3 w-40 max-w-full" />
              </div>
              <Skeleton className="h-6 w-12 shrink-0" />
            </div>
          ))}
        </div>
        <div className="order-1 flex flex-col gap-4 rounded-lg border border-border border-t-2 border-t-primary bg-surface p-5 shadow-xs lg:order-2">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-5 w-20" />
          </div>
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-8 w-full" />
        </div>
      </div>
    </div>
  );
}

function Kpi({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: typeof FileText;
  label: string;
  value: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="group flex min-w-0 flex-col justify-between gap-5 rounded-lg border border-border bg-surface p-4 shadow-xs transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-sm focus-visible:ring-[3px] focus-visible:ring-ring/35 focus-visible:outline-none sm:p-5"
    >
      <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-muted-foreground group-hover:text-foreground">
        <Icon aria-hidden="true" className="size-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </span>
      <span className="font-heading text-3xl leading-none font-semibold tabular-nums transition-colors group-hover:text-primary sm:text-4xl">
        {value}
      </span>
    </Link>
  );
}
