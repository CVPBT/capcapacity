import { getTranslations } from "next-intl/server";
import ListingForm from "@/features/listings/components/listing-form";

export default async function NewNeedPage() {
  const t = await getTranslations("Listings");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">{t("newNeed")}</h1>
      <ListingForm kind="need" />
    </div>
  );
}
