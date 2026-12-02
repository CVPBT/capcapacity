import { ArrowRight, Package, Search } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export const instant = false;

export default async function PublishPage() {
  const t = await getTranslations("Listings");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("publishTitle")}
        description={t("publishSubtitle")}
        titleAs="h2"
      />

      <section className="border-y border-border">
        <PublishRow
          icon={Package}
          tone="availability"
          title={t("publishOfferTitle")}
          description={t("publishOfferBody")}
          cta={t("publishOfferCta")}
          href="/company/offers/new"
        />
        <PublishRow
          icon={Search}
          tone="demand"
          title={t("publishNeedTitle")}
          description={t("publishNeedBody")}
          cta={t("publishNeedCta")}
          href="/company/needs/new"
          border
        />
      </section>
    </div>
  );
}

function PublishRow({
  icon: Icon,
  tone,
  title,
  description,
  cta,
  href,
  border = false,
}: {
  icon: typeof Package;
  tone: "availability" | "demand";
  title: string;
  description: string;
  cta: string;
  href: string;
  border?: boolean;
}) {
  return (
    <div
      className={
        border
          ? "grid gap-5 border-t border-border py-6 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start sm:gap-6"
          : "grid gap-5 py-6 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-start sm:gap-6"
      }
    >
      <div className="flex items-center gap-3">
        <span
          className={
            tone === "availability"
              ? "grid size-10 shrink-0 place-items-center rounded-md border border-accent/40 bg-accent-subtle text-accent-foreground"
              : "grid size-10 shrink-0 place-items-center rounded-md border border-primary/25 bg-primary/10 text-primary"
          }
        >
          <Icon aria-hidden="true" className="size-5" strokeWidth={1.5} />
        </span>
      </div>

      <div className="min-w-0">
        <h3 className="text-h3">{title}</h3>
        <p className="mt-1.5 max-w-[58ch] text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>

      <div className="flex items-center sm:justify-end">
        <Link
          href={href}
          className={buttonVariants({ size: "sm", className: "shrink-0" })}
        >
          {cta}
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}
