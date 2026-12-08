import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import AccountSettings from "@/features/account/components/account-settings";
import { createCaller } from "@/server/api/caller";
import { requireSession } from "@/server/auth/session";

type Props = {
  params: Promise<{ locale: string }>;
};

export default async function AccountPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations("Account");

  return (
    <div className="flex flex-col gap-6">
      <header className="border-b border-border pb-4">
        <h1 className="max-w-[22ch] text-h1 text-balance">{t("title")}</h1>
      </header>

      <Suspense fallback={<AccountSkeleton />}>
        <AccountContent locale={locale} />
      </Suspense>
    </div>
  );
}

function AccountSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <Skeleton className="h-8 w-full max-w-xl" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-52 w-full" />
    </div>
  );
}

async function AccountContent({ locale }: { locale: string }) {
  const session = await requireSession(locale);
  const caller = await createCaller();

  // Remove sessões expiradas/duplicadas antes de listar as sessões no cliente.
  await caller.me.pruneSessions();

  const me = await caller.me.get();

  return (
    <AccountSettings
      user={me.user}
      organization={me.organization}
      role={me.role}
      currentSessionId={session.session.id}
    />
  );
}
