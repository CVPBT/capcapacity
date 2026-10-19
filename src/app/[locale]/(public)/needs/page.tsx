import { getTranslations } from "next-intl/server";
import PublicListings from "@/features/listings/components/public-listings";

export default async function PublicNeedsPage() {
  const t = await getTranslations("Public");

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-10">
      <h1 className="text-3xl font-semibold">{t("needs")}</h1>
      <PublicListings kind="need" />
    </main>
  );
}
