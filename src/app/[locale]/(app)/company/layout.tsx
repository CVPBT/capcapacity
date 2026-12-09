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
      <div className="grid items-start gap-x-10 gap-y-6 lg:grid-cols-[13.5rem_minmax(0,1fr)]">
        <aside className="min-w-0 lg:sticky lg:top-24 lg:pr-1">
          <div className="lg:rounded-xl lg:border lg:border-border/80 lg:bg-surface/70 lg:p-3 lg:shadow-xs">
            <Suspense fallback={<CompanyNavFallback />}>
              <CompanyNav />
            </Suspense>
          </div>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </>
  );
}

function CompanyNavFallback() {
  return (
    <div aria-hidden="true" className="min-w-0">
      <div className="mb-3 hidden h-3 w-16 animate-pulse rounded bg-surface-subtle motion-reduce:animate-none lg:block" />
      <div className="flex gap-2 overflow-hidden border-b border-border pb-3 lg:flex-col lg:items-stretch lg:gap-1.5 lg:border-b-0 lg:pb-0">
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
            className="h-10 w-24 shrink-0 animate-pulse rounded-md bg-surface-subtle motion-reduce:animate-none lg:w-full"
          />
        ))}
      </div>
    </div>
  );
}
