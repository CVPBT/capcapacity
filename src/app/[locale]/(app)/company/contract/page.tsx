import { LockKeyhole } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import ActivateCompany from "@/features/company/components/activate-company";
import { ContractAcceptanceForm } from "@/features/contracts/components/contract-acceptance-form";
import { FullTermsLink } from "@/features/deals/components/full-terms-link";
import { formatDate } from "@/features/deals/format";
import { noIndexMetadata } from "@/lib/seo";
import { auth } from "@/server/auth";
import { redirectWithoutOrganization } from "@/server/auth/redirects";
import { requireSession } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  CURRENT_TERMS_VERSION,
  getActiveContract,
} from "@/server/modules/contracts/service";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ returnTo?: string | string[] }>;
};

export const instant = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({
    locale,
    namespace: "Contracts.page",
  });

  return noIndexMetadata(t("title"));
}

function safeReturnTo(
  value: string | string[] | undefined,
  locale: string,
): string {
  const raw = Array.isArray(value) ? value[0] : value;
  const fallback = `/${locale}/company`;

  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return fallback;
  }

  if (raw.includes("\\")) {
    return fallback;
  }

  if (raw === `/${locale}` || raw.startsWith(`/${locale}/`)) {
    return raw;
  }

  return `/${locale}${raw}`;
}

export default async function CompanyContractPage({
  params,
  searchParams,
}: Props) {
  const { locale } = await params;
  const rawSearchParams = await searchParams;
  const t = await getTranslations("Contracts.page");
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

  const db = getPrisma();
  const organizationId = session.session.activeOrganizationId;
  const [membership, contract] = await Promise.all([
    db.member.findFirst({
      where: { userId: session.user.id, organizationId },
      select: { role: true },
    }),
    getActiveContract(db, organizationId),
  ]);
  const canAccept =
    membership?.role === "owner" || membership?.role === "admin";
  const returnTo = safeReturnTo(rawSearchParams.returnTo, locale);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={t("title")} titleAs="h2" />

      <Card className="max-w-2xl">
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={contract ? "success" : "warning"}>
              {contract ? t("activeBadge") : t("inactiveBadge")}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {t("termsVersion", { version: CURRENT_TERMS_VERSION })}
            </span>
          </div>
          <CardTitle className="mt-1">{t("statusTitle")}</CardTitle>
          <CardDescription>
            {contract ? t("activeBody") : t("inactiveBody")}
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-5">
          {contract ? (
            <dl className="grid gap-x-8 gap-y-3 border-t border-border pt-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="label-tech">{t("signedOnLabel")}</dt>
                <dd className="mt-1">
                  {t("signedOn", {
                    date: formatDate(contract.acceptedAt.toISOString(), locale),
                  })}
                </dd>
              </div>
              <div>
                <dt className="label-tech">{t("signedByLabel")}</dt>
                <dd className="mt-1">{contract.acceptedBy.name}</dd>
              </div>
            </dl>
          ) : canAccept ? (
            <div className="border-t border-border pt-4">
              <ContractAcceptanceForm
                termsVersion={CURRENT_TERMS_VERSION}
                returnTo={returnTo}
              />
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-lg border border-border bg-surface-subtle p-4">
              <LockKeyhole
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              />
              <div>
                <p className="text-sm font-medium text-foreground">
                  {t("readOnlyTitle")}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {t("readOnlyBody")}
                </p>
              </div>
            </div>
          )}

          <div className="border-t border-border pt-4">
            <FullTermsLink />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
