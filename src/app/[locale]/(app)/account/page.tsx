import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";
import { auth } from "@/server/auth";

export default async function AccountPage() {
  const t = await getTranslations("Account");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <Suspense
        fallback={
          <div className="h-24 animate-pulse rounded-md bg-neutral-100" />
        }
      >
        <AccountContent />
      </Suspense>
    </div>
  );
}

async function AccountContent() {
  const t = await getTranslations("Account");
  const caller = await createCaller();
  const [me, organizations] = await Promise.all([
    caller.me.get(),
    auth.api.listOrganizations({ headers: await headers() }),
  ]);

  return (
    <>
      <p className="text-sm text-neutral-600">
        {t("signedInAs")} <strong>{me.user.email}</strong>
      </p>

      <p className="text-sm text-neutral-600">
        {t("role")}: <strong>{me.role ?? "—"}</strong>
      </p>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-neutral-500">
          {t("organization")}
        </h2>

        {organizations && organizations.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {organizations.map((organization) => (
              <li key={organization.id}>
                {organization.name}{" "}
                <span className="text-neutral-400">({organization.slug})</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-neutral-600">
            {t("noOrganization")}{" "}
            <Link href="/onboarding" className="underline">
              {t("goToOnboarding")}
            </Link>
          </p>
        )}
      </section>
    </>
  );
}
