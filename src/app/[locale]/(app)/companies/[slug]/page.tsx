import {
  ArrowLeft,
  Globe,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { monogram } from "@/features/listings/format";
import { Link } from "@/i18n/navigation";
import { createCaller } from "@/server/api/caller";

type Props = {
  params: Promise<{ locale: string; slug: string }>;
};

function parseMetadata(value: string | null): Record<string, unknown> {
  if (!value) {
    return {};
  }

  try {
    const parsed = JSON.parse(value);

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }

    return {};
  } catch {
    return {};
  }
}

export default function CompanyPage({ params }: Props) {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Suspense
        fallback={
          <div className="h-40 animate-pulse rounded-md bg-surface-subtle" />
        }
      >
        <CompanyContent params={params} />
      </Suspense>
    </div>
  );
}

async function CompanyContent({ params }: Props) {
  const { slug } = await params;
  const t = await getTranslations("Public");
  const caller = await createCaller();
  const company = await caller.company.bySlug({ slug });

  if (!company) {
    notFound();
  }

  const metadata = parseMetadata(company.metadata);
  const contactEmail =
    typeof metadata.contactEmail === "string" ? metadata.contactEmail : null;
  const contactPhone =
    typeof metadata.contactPhone === "string" ? metadata.contactPhone : null;

  return (
    <>
      <Link
        href="/market"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        <ArrowLeft aria-hidden="true" className="size-3.5" />
        {t("backToMarket")}
      </Link>

      <header className="flex flex-col gap-4 border-b border-border pb-6">
        <div className="flex items-start gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-md bg-primary font-heading text-base font-semibold text-primary-foreground">
            {monogram(company.name)}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-h1">{company.name}</h1>
              <Badge variant="success">
                <ShieldCheck aria-hidden="true" className="size-3" />
                {t("verified")}
              </Badge>
            </div>
            {company.profile?.location ? (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                <MapPin aria-hidden="true" className="size-3.5" />
                {company.profile.location}
              </p>
            ) : null}
          </div>
        </div>

        {company.profile?.description ? (
          <p className="max-w-[70ch] whitespace-pre-line text-muted-foreground">
            {company.profile.description}
          </p>
        ) : null}

        <dl className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
          {company.profile?.website ? (
            <div className="flex items-center gap-2">
              <Globe
                aria-hidden="true"
                className="size-3.5 text-muted-foreground"
              />
              <dt className="sr-only">{t("website")}</dt>
              <dd>
                <a
                  href={company.profile.website}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {company.profile.website.replace(/^https?:\/\//, "")}
                </a>
              </dd>
            </div>
          ) : null}

          {contactEmail ? (
            <div className="flex items-center gap-2">
              <Mail
                aria-hidden="true"
                className="size-3.5 text-muted-foreground"
              />
              <dt className="sr-only">{t("email")}</dt>
              <dd>
                <a
                  href={`mailto:${contactEmail}`}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {contactEmail}
                </a>
              </dd>
            </div>
          ) : null}

          {contactPhone ? (
            <div className="flex items-center gap-2">
              <Phone
                aria-hidden="true"
                className="size-3.5 text-muted-foreground"
              />
              <dt className="sr-only">{t("phone")}</dt>
              <dd className="text-muted-foreground">{contactPhone}</dd>
            </div>
          ) : null}
        </dl>
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-h3">{t("activeOffers")}</h2>
        {company.offers.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
            {company.offers.map((offer) => (
              <li
                key={offer.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    <Link
                      href={`/offers/${offer.id}`}
                      className="hover:text-primary"
                    >
                      {offer.title}
                    </Link>
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {offer.category.name}
                  </p>
                </div>
                <Link
                  href={`/offers/${offer.id}`}
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t("viewOffer")}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-h3">{t("activeNeeds")}</h2>
        {company.needs.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("empty")}</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
            {company.needs.map((need) => (
              <li
                key={need.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    <Link
                      href={`/needs/${need.id}`}
                      className="hover:text-primary"
                    >
                      {need.title}
                    </Link>
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {need.category.name}
                  </p>
                </div>
                <Link
                  href={`/needs/${need.id}`}
                  className="text-sm font-medium text-primary underline-offset-4 hover:underline"
                >
                  {t("viewNeed")}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
