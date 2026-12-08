import {
  Building2,
  ClipboardList,
  FileCheck2,
  Handshake,
  PackageOpen,
  Star,
  Users,
} from "lucide-react";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { regionName } from "@/features/company/regions";
import { Link } from "@/i18n/navigation";
import { requirePlatformAdmin } from "@/server/auth/platform-admin";
import { getPrisma } from "@/server/db/client";
import { getAdminCompanyDetail } from "@/server/modules/admin/companies";

type Props = {
  params: Promise<{ locale: string; id: string }>;
};

export const instant = false;

function safeWebsiteUrl(value: string): string | null {
  try {
    const url = new URL(value);

    return url.protocol === "http:" || url.protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Admin.companies" });

  return {
    title: t("detailMetaTitle"),
    robots: { index: false, follow: false },
  };
}

export default async function AdminCompanyDetailPage({ params }: Props) {
  const { locale, id } = await params;
  await requirePlatformAdmin(locale);

  const t = await getTranslations("Admin.companies");
  const format = await getFormatter();
  const company = await getAdminCompanyDetail(getPrisma(), id);

  if (!company) {
    notFound();
  }

  const websiteUrl = company.profile.website
    ? safeWebsiteUrl(company.profile.website)
    : null;

  const dateTime = (value: Date) =>
    format.dateTime(value, { dateStyle: "medium", timeStyle: "short" });

  const stats = [
    {
      key: "members" as const,
      label: t("members"),
      value: company.counts.members,
      icon: Users,
      detail: null,
    },
    {
      key: "activeOffers" as const,
      label: t("activeOffers"),
      value: company.counts.activeOffers,
      icon: PackageOpen,
      detail: null,
    },
    {
      key: "activeNeeds" as const,
      label: t("activeNeeds"),
      value: company.counts.activeNeeds,
      icon: ClipboardList,
      detail: null,
    },
    {
      key: "acceptedIntroductions" as const,
      label: t("acceptedIntroductions"),
      value: company.counts.acceptedIntroductions,
      icon: Handshake,
      detail: null,
    },
    {
      key: "feedback" as const,
      label: t("feedback"),
      value: company.counts.feedbackCount,
      icon: Star,
      detail:
        company.counts.feedbackCount === 0
          ? t("noFeedback")
          : t("feedbackAverage", {
              average: format.number(company.counts.feedbackAverage ?? 0, {
                maximumFractionDigits: 1,
              }),
            }),
    },
  ];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow={t("detailEyebrow")}
        title={company.name}
        description={company.slug}
        titleAs="h2"
        actions={
          <>
            <Badge
              variant={
                company.contractStatus === "active" ? "success" : "warning"
              }
            >
              {company.contractStatus === "active"
                ? t("contractActive")
                : t("contractMissing")}
            </Badge>
            <Link
              href="/admin/companies"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {t("backToList")}
            </Link>
          </>
        }
      />

      <dl className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 xl:grid-cols-5">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div key={stat.key} className="flex flex-col gap-3 bg-surface p-5">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                  {stat.label}
                </dt>
                <Icon
                  aria-hidden="true"
                  className="size-4 text-muted-foreground"
                  strokeWidth={1.75}
                />
              </div>
              <dd className="font-heading text-3xl leading-none font-semibold tabular-nums">
                {stat.value}
              </dd>
              {stat.detail ? (
                <p className="text-xs text-muted-foreground">{stat.detail}</p>
              ) : null}
            </div>
          );
        })}
      </dl>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Building2
                aria-hidden="true"
                className="size-4 text-muted-foreground"
                strokeWidth={1.75}
              />
              <CardTitle>{t("profileTitle")}</CardTitle>
            </div>
            <CardDescription>
              {company.profile.description ?? t("notProvided")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-5 sm:grid-cols-2">
              <ProfileField label={t("website")}>
                {websiteUrl ? (
                  <a
                    href={websiteUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="break-all text-primary underline-offset-4 hover:underline"
                  >
                    {websiteUrl.replace(/^https?:\/\//, "")}
                  </a>
                ) : (
                  <span className="break-all text-muted-foreground">
                    {company.profile.website ?? t("notProvided")}
                  </span>
                )}
              </ProfileField>
              <ProfileField label={t("region")}>
                {company.profile.region
                  ? regionName(company.profile.region, locale)
                  : t("notProvided")}
              </ProfileField>
              <ProfileField label={t("city")}>
                {company.profile.city ?? t("notProvided")}
              </ProfileField>
              <ProfileField label={t("sector")}>
                {company.metadata.sector ?? t("notProvided")}
              </ProfileField>
              <ProfileField label={t("size")}>
                {company.metadata.companySize ?? t("notProvided")}
              </ProfileField>
              <div className="flex flex-col gap-2 sm:col-span-2">
                <dt className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
                  {t("certifications")}
                </dt>
                <dd className="flex flex-wrap gap-2">
                  {company.metadata.certifications.length === 0 ? (
                    <span className="text-sm text-muted-foreground">
                      {t("notProvided")}
                    </span>
                  ) : (
                    company.metadata.certifications.map((certification) => (
                      <Badge key={certification} variant="outline">
                        {certification}
                      </Badge>
                    ))
                  )}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <FileCheck2
                aria-hidden="true"
                className="size-4 text-muted-foreground"
                strokeWidth={1.75}
              />
              <CardTitle>{t("contractsTitle")}</CardTitle>
            </div>
            <CardDescription>
              {t("currentTerms", { version: company.currentTermsVersion })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {company.contracts.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("contractsEmpty")}
              </p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {company.contracts.map((contract) => (
                  <li
                    key={contract.id}
                    className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">
                        {t("contractVersion", {
                          version: contract.termsVersion,
                        })}
                      </span>
                      <Badge
                        variant={contract.isCurrent ? "success" : "outline"}
                      >
                        {contract.isCurrent
                          ? t("contractCurrent")
                          : t("contractHistorical")}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {t("signedAt", { date: dateTime(contract.acceptedAt) })}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t("signedBy", { name: contract.acceptedBy.name })}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("recentIntroductionsTitle")}</CardTitle>
          <CardDescription>{t("recentIntroductionsNote")}</CardDescription>
        </CardHeader>
        <CardContent>
          {company.recentAcceptedIntroductions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              {t("recentIntroductionsEmpty")}
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {company.recentAcceptedIntroductions.map((introduction) => (
                <li
                  key={introduction.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                >
                  <Badge variant="success">{t("statusAccepted")}</Badge>
                  <p className="text-xs text-muted-foreground">
                    {t("introductionCreated", {
                      date: dateTime(introduction.createdAt),
                    })}
                    {" · "}
                    {t("introductionUpdated", {
                      date: dateTime(introduction.updatedAt),
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ProfileField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="text-sm break-words">{children}</dd>
    </div>
  );
}
