import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CompanyNav } from "@/components/shared/company-nav";

type Props = {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
};

export default async function CompanyLayout({ children, params }: Props) {
  await params;
  const t = await getTranslations("Company");

  return (
    <>
      <h1 className="sr-only">{t("title")}</h1>
      <div className="grid items-start gap-x-8 gap-y-5 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <aside className="min-w-0 lg:sticky lg:top-24">
          <Suspense fallback={<CompanyNavFallback />}>
            <CompanyNav />
          </Suspense>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </>
  );
}

function CompanyNavFallback() {
  return (
    <div
      aria-hidden="true"
      className="flex gap-2 overflow-hidden border-b border-border pb-3 lg:flex-col lg:items-stretch lg:border-r lg:border-b-0 lg:pr-4 lg:pb-0"
    >
      {[
        "overview",
        "publications",
        "deals",
        "reputation",
        "profile",
        "team",
      ].map((item) => (
        <span
          key={item}
          className="h-9 w-24 shrink-0 animate-pulse rounded-sm bg-surface-subtle motion-reduce:animate-none lg:w-full"
        />
      ))}
    </div>
  );
}
