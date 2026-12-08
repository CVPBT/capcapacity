import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { ContractGate } from "@/features/contracts/components/contract-gate";
import ListingForm from "@/features/listings/components/listing-form";
import { createCaller } from "@/server/api/caller";
import { auth } from "@/server/auth";
import { getPrisma } from "@/server/db/client";
import { FREE_PLAN_LIMITS } from "@/server/modules/billing/limits";
import { hasActiveContract } from "@/server/modules/contracts/service";

// A quota da empresa é lida no servidor; a página não é estática.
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

  const caller = await createCaller();
  const needs = await caller.need.listMine().catch(() => []);
  const used = needs.filter((need) => need.status !== "ARCHIVED").length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("newNeed")} titleAs="h2" />
      <ListingForm
        kind="need"
        quota={{ used, limit: FREE_PLAN_LIMITS.listingsPerKind }}
      />
    </div>
  );
}
