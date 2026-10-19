import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import ActivateCompany from "@/features/company/components/activate-company";
import CompanyProfileForm from "@/features/company/components/company-profile-form";
import { createCaller } from "@/server/api/caller";
import { auth } from "@/server/auth";
import { getSession } from "@/server/auth/session";

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function CompanyPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations("Company");

  return (
    <section className="flex flex-col gap-6">
      <div className="flex max-w-[65ch] flex-col gap-1">
        <h2 className="text-h3">{t("editTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      <Suspense fallback={<ProfileSkeleton />}>
        <CompanyProfile locale={locale} />
      </Suspense>
    </section>
  );
}

function ProfileSkeleton() {
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-28" />
    </div>
  );
}

async function CompanyProfile({ locale }: { locale: string }) {
  const session = await getSession();

  if (!session?.session.activeOrganizationId) {
    const organizations = await auth.api.listOrganizations({
      headers: await headers(),
    });

    if (!organizations || organizations.length === 0) {
      redirect(`/${locale}/onboarding`);
    }

    return <ActivateCompany organizationId={organizations[0].id} />;
  }

  const caller = await createCaller();
  const profile = await caller.organization.profile();

  return <CompanyProfileForm initial={profile} />;
}
