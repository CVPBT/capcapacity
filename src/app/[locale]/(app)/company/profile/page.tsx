import { headers } from "next/headers";
import { redirect } from "next/navigation";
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

export default function CompanyProfilePage({ params }: Props) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <CompanyProfile params={params} />
    </Suspense>
  );
}

function ProfileSkeleton() {
  return (
    <div
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
      aria-hidden="true"
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3 border-b border-border pb-5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-4 w-full max-w-md" />
        </div>
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-36 w-full" />
      </div>
    </div>
  );
}

async function CompanyProfile({ params }: Props) {
  const { locale } = await params;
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
  const [offers, needs, matches] = await Promise.all([
    caller.offer.listMine(),
    caller.need.listMine(),
    caller.match.list({ scope: "all" }),
  ]);

  return (
    <CompanyProfileForm
      initial={profile}
      stats={{
        activeOffers: offers.filter((offer) => offer.status === "ACTIVE")
          .length,
        activeNeeds: needs.filter((need) => need.status === "ACTIVE").length,
        matches: matches.length,
        members: profile.memberCount,
      }}
    />
  );
}
