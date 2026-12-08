import { TRPCError } from "@trpc/server";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { assertRole } from "@/server/api/trpc";
import { MANAGED_DEALS_TERMS_VERSION } from "@/server/modules/deals/terms";

// A versão dos termos é única para toda a plataforma. A aceitação é
// organizacional: uma empresa assina uma vez e o registo prova quem assinou,
// quando e qual a versão aceite.
export const CURRENT_TERMS_VERSION = MANAGED_DEALS_TERMS_VERSION;

type Db = PrismaClient;

const contractSelect = {
  id: true,
  organizationId: true,
  termsVersion: true,
  acceptedAt: true,
  acceptedByUserId: true,
  acceptedBy: { select: { id: true, name: true } },
  createdAt: true,
  updatedAt: true,
} as const satisfies Prisma.OrganizationContractSelect;

export type ActiveContract = Prisma.OrganizationContractGetPayload<{
  select: typeof contractSelect;
}>;

export type ActiveContractSummary = {
  organizationId: string;
  termsVersion: string;
  acceptedAt: Date;
};

export async function getActiveContract(
  db: Db,
  organizationId: string,
): Promise<ActiveContract | null> {
  return db.organizationContract.findUnique({
    where: {
      organizationId_termsVersion: {
        organizationId,
        termsVersion: CURRENT_TERMS_VERSION,
      },
    },
    select: contractSelect,
  });
}

export async function hasActiveContract(
  db: Db,
  organizationId: string,
): Promise<boolean> {
  const contract = await db.organizationContract.findUnique({
    where: {
      organizationId_termsVersion: {
        organizationId,
        termsVersion: CURRENT_TERMS_VERSION,
      },
    },
    select: { id: true },
  });

  return Boolean(contract);
}

export async function requireActiveContract(
  db: Db,
  organizationId: string,
): Promise<ActiveContract> {
  const contract = await getActiveContract(db, organizationId);

  if (!contract) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "CONTRACT_REQUIRED",
    });
  }

  return contract;
}

// Só owner/admin assinam em nome da empresa. Repetir a aceitação é
// idempotente: devolve o registo original sem alterar quem assinou ou quando.
export async function acceptContract(args: {
  db: Db;
  organizationId: string;
  userId: string;
  role: string;
  termsVersion?: string;
}): Promise<ActiveContract> {
  const { db, organizationId, userId, role } = args;
  const termsVersion = args.termsVersion ?? CURRENT_TERMS_VERSION;

  assertRole(role, ["owner", "admin"]);

  if (termsVersion !== CURRENT_TERMS_VERSION) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "TERMS_VERSION_MISMATCH",
    });
  }

  return db.organizationContract.upsert({
    where: {
      organizationId_termsVersion: {
        organizationId,
        termsVersion,
      },
    },
    create: {
      organizationId,
      termsVersion,
      acceptedByUserId: userId,
    },
    update: {},
    select: contractSelect,
  });
}

// Carrega os contratos ativos de várias organizações numa única query, para
// que as listagens de introduções não façam N+1 por cartão.
export async function getActiveContractsForOrganizations(
  db: Db,
  organizationIds: string[],
): Promise<Map<string, ActiveContractSummary>> {
  const ids = [...new Set(organizationIds)];

  if (ids.length === 0) {
    return new Map();
  }

  const contracts = await db.organizationContract.findMany({
    where: {
      organizationId: { in: ids },
      termsVersion: CURRENT_TERMS_VERSION,
    },
    select: {
      organizationId: true,
      termsVersion: true,
      acceptedAt: true,
    },
  });

  return new Map(
    contracts.map((contract) => [contract.organizationId, contract]),
  );
}
