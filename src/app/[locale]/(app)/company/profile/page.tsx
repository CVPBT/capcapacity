import { headers } from "next/headers";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import ActivateCompany from "@/features/company/components/activate-company";
import CompanyProfileForm from "@/features/company/components/company-profile-form";
import { createCaller } from "@/server/api/caller";
import { auth } from "@/server/auth";
import { redirectWithoutOrganization } from "@/server/auth/redirects";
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
    <div className="flex flex-col gap-4" aria-hidden="true">
      <div className="flex flex-col gap-4 border-b border-border pb-4">
        <Skeleton className="h-9 w-72 max-w-full" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="flex h-full flex-col overflow-hidden rounded-lg border border-border border-t-2 border-t-primary bg-surface shadow-xs">
          <div className="grid grid-cols-2 border-b border-border">
            <div className="flex min-h-12 items-center justify-center">
              <Skeleton className="h-4 w-20" />
            </div>
            <div className="flex min-h-12 items-center justify-center">
              <Skeleton className="h-4 w-24" />
            </div>
          </div>
          <div className="flex flex-1 flex-col gap-4 px-5 py-5 sm:px-6">
            <Skeleton className="h-10 w-full" />
            <div className="grid gap-4 sm:grid-cols-2">
              {["size", "country", "city"].map((key) => (
                <Skeleton key={key} className="h-10 w-full" />
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-border bg-surface-subtle/35 px-5 py-4 sm:px-6">
            <Skeleton className="h-10 w-32" />
            <Skeleton className="h-11 w-40" />
          </div>
        </div>

        <Skeleton className="h-[32rem] w-full rounded-lg" />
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
      redirectWithoutOrganization(locale, session?.user.email);
    }

    return <ActivateCompany organizationId={organizations[0].id} />;
  }

  const caller = await createCaller();
  const profile = await caller.organization.profile();

  return <CompanyProfileForm initial={profile} />;
}
