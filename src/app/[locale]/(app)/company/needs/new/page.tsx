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

export default async function NewNeedPage() {
  const t = await getTranslations("Listings");
  const session = await auth.api.getSession({ headers: await headers() });
  const organizationId = session?.session.activeOrganizationId ?? null;
  const canCreate = organizationId
    ? await hasActiveContract(getPrisma(), organizationId)
    : false;

  if (!canCreate) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t("newNeed")} titleAs="h2" />
        <ContractGate returnTo="/company/needs/new" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("newNeed")} titleAs="h2" />
      <ListingForm kind="need" />
    </div>
  );
}
