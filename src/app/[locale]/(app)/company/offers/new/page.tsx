import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { ContractGate } from "@/features/contracts/components/contract-gate";
import ListingForm from "@/features/listings/components/listing-form";
import { auth } from "@/server/auth";
import { getPrisma } from "@/server/db/client";
import { hasActiveContract } from "@/server/modules/contracts/service";

// A página lê a sessão e o contrato da empresa; não é estática.
export const instant = false;

export default async function NewOfferPage() {
  const t = await getTranslations("Listings");
  const session = await auth.api.getSession({ headers: await headers() });
  const organizationId = session?.session.activeOrganizationId ?? null;
  const canCreate = organizationId
    ? await hasActiveContract(getPrisma(), organizationId)
    : false;

  if (!canCreate) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t("newOffer")} titleAs="h2" />
        <ContractGate returnTo="/company/offers/new" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("newOffer")} titleAs="h2" />
      <ListingForm kind="offer" />
    </div>
  );
}
