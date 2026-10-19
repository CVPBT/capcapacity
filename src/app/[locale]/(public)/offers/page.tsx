import { getTranslations } from "next-intl/server";
import PublicListings from "@/features/listings/components/public-listings";

export default async function PublicOffersPage() {
  const t = await getTranslations("Public");

  return (
    <main>
      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-[78rem] px-5 py-10 sm:px-8 sm:py-12">
          <p className="label-tech">{t("marketLabel")}</p>
          <h1 className="mt-3 text-h1">{t("offersTitle")}</h1>
          <p className="mt-3 max-w-[58ch] text-muted-foreground">
            {t("offersSubtitle")}
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-[78rem] px-5 py-8 sm:px-8 sm:py-10">
        <PublicListings kind="offer" />
      </section>
    </main>
  );
}
