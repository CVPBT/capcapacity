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
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <p className="label-tech">{t("eyebrow")}</p>
        <h1 className="text-h2">{t("title")}</h1>
      </div>

      <Suspense fallback={<CompanyNavFallback />}>
        <CompanyNav />
      </Suspense>

      {children}
    </div>
  );
}

function CompanyNavFallback() {
  return (
    <div
      aria-hidden="true"
      className="h-10 w-full max-w-md animate-pulse rounded-md bg-surface-subtle motion-reduce:animate-none"
    />
  );
}
