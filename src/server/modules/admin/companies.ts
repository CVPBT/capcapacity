import type { PrismaClient } from "@/generated/prisma/client";
import { CURRENT_TERMS_VERSION } from "@/server/modules/contracts/service";

type Db = PrismaClient;

export const ADMIN_COMPANIES_PAGE_SIZE = 20;
export const ADMIN_COMPANIES_MAX_PAGE_SIZE = 50;
export const ADMIN_COMPANY_RECENT_INTRODUCTIONS = 10;

/**
 * Projeção segura do `organization.metadata`. Só os campos de perfil público
 * são lidos; contactos (nome/email/telefone), NIF e CAE nunca saem do serviço.
 */
export type AdminCompanyMetadata = {
  sector: string | null;
  companySize: string | null;
  certifications: string[];
};

export type AdminCompanyContractSummary = {
  termsVersion: string;
  acceptedAt: Date;
  acceptedBy: { id: string; name: string };
};

export type AdminCompanyListItem = {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
  metadata: Pick<AdminCompanyMetadata, "sector" | "companySize">;
  contractStatus: "active" | "not_signed";
  contract: AdminCompanyContractSummary | null;
  memberCount: number;
  activeOffers: number;
  activeNeeds: number;
};

export type AdminCompanyListResult = {
  items: AdminCompanyListItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  currentTermsVersion: string;
};

export type AdminCompanyContractHistoryItem = AdminCompanyContractSummary & {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  isCurrent: boolean;
};

export type AdminCompanyIntroductionSummary = {
  id: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Detalhe administrativo, deliberadamente sem contactos e sem o conteúdo das
 * introduções. As introduções recentes expõem apenas datas e estado.
 */
export type AdminCompanyDetail = {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
  metadata: AdminCompanyMetadata;
  profile: {
    description: string | null;
    website: string | null;
    city: string | null;
    region: string | null;
  };
  contractStatus: "active" | "not_signed";
  currentTermsVersion: string;
  contracts: AdminCompanyContractHistoryItem[];
  counts: {
    members: number;
    activeOffers: number;
    activeNeeds: number;
    acceptedIntroductions: number;
    feedbackCount: number;
    feedbackAverage: number | null;
  };
  recentAcceptedIntroductions: AdminCompanyIntroductionSummary[];
};

const emptyMetadata: AdminCompanyMetadata = {
  sector: null,
  companySize: null,
  certifications: [],
};

function readText(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();

  return trimmed.length > 0 ? trimmed : null;
}

function parseMetadata(value: string | null): AdminCompanyMetadata {
  if (!value) {
    return { ...emptyMetadata };
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(value);
  } catch {
    return { ...emptyMetadata };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ...emptyMetadata };
  }

  const record = parsed as Record<string, unknown>;
  const certifications = Array.isArray(record.certifications)
    ? record.certifications
        .map((item) => readText(item))
        .filter((item): item is string => item !== null)
    : [];

  return {
    sector: readText(record.sector),
    companySize: readText(record.companySize),
    certifications,
  };
}

function normalizePositiveInteger(value: number | undefined, fallback: number) {
  if (value === undefined || !Number.isFinite(value)) {
    return fallback;
  }

  const normalized = Math.floor(value);

  return normalized > 0 ? normalized : fallback;
}

function normalizePageSize(value: number | undefined) {
  return Math.min(
    normalizePositiveInteger(value, ADMIN_COMPANIES_PAGE_SIZE),
    ADMIN_COMPANIES_MAX_PAGE_SIZE,
  );
}

function roundOneDecimal(value: number | null): number | null {
  if (value === null) {
    return null;
  }

  return Math.round(value * 10) / 10;
}

/**
 * Lista organizações para a área de administração. Os agregados são
 * carregados em lote (groupBy) para não fazer N+1 por empresa.
 */
export async function listAdminCompanies(args: {
  db: Db;
  query?: string;
  page?: number;
  pageSize?: number;
}): Promise<AdminCompanyListResult> {
  const { db } = args;
  const query = args.query?.trim() ?? "";
  const pageSize = normalizePageSize(args.pageSize);
  const where = query
    ? {
        OR: [
          { name: { contains: query, mode: "insensitive" as const } },
          { slug: { contains: query, mode: "insensitive" as const } },
        ],
      }
    : {};

  const total = await db.organization.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(
    normalizePositiveInteger(args.page, 1),
    Math.max(totalPages, 1),
  );

  const organizations = await db.organization.findMany({
    where,
    orderBy: [{ name: "asc" }, { id: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      name: true,
      slug: true,
      createdAt: true,
      metadata: true,
    },
  });

  const organizationIds = organizations.map((organization) => organization.id);

  if (organizationIds.length === 0) {
    return {
      items: [],
      total,
      page,
      pageSize,
      totalPages,
      currentTermsVersion: CURRENT_TERMS_VERSION,
    };
  }

  const [members, offers, needs, contracts] = await Promise.all([
    db.member.groupBy({
      by: ["organizationId"],
      where: { organizationId: { in: organizationIds } },
      _count: { _all: true },
    }),
    db.offer.groupBy({
      by: ["organizationId"],
      where: {
        organizationId: { in: organizationIds },
        status: "ACTIVE",
      },
      _count: { _all: true },
    }),
    db.need.groupBy({
      by: ["organizationId"],
      where: {
        organizationId: { in: organizationIds },
        status: "ACTIVE",
      },
      _count: { _all: true },
    }),
    db.organizationContract.findMany({
      where: {
        organizationId: { in: organizationIds },
        termsVersion: CURRENT_TERMS_VERSION,
      },
      select: {
        organizationId: true,
        termsVersion: true,
        acceptedAt: true,
        acceptedBy: { select: { id: true, name: true } },
      },
    }),
  ]);

  const memberCounts = new Map(
    members.map((row) => [row.organizationId, row._count._all]),
  );
  const offerCounts = new Map(
    offers.map((row) => [row.organizationId, row._count._all]),
  );
  const needCounts = new Map(
    needs.map((row) => [row.organizationId, row._count._all]),
  );
  const activeContracts = new Map(
    contracts.map((contract) => [
      contract.organizationId,
      {
        termsVersion: contract.termsVersion,
        acceptedAt: contract.acceptedAt,
        acceptedBy: contract.acceptedBy,
      },
    ]),
  );

  return {
    total,
    page,
    pageSize,
    totalPages,
    currentTermsVersion: CURRENT_TERMS_VERSION,
    items: organizations.map((organization) => {
      const metadata = parseMetadata(organization.metadata);
      const contract = activeContracts.get(organization.id) ?? null;

      return {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        createdAt: organization.createdAt,
        metadata: {
          sector: metadata.sector,
          companySize: metadata.companySize,
        },
        contractStatus: contract ? "active" : "not_signed",
        contract,
        memberCount: memberCounts.get(organization.id) ?? 0,
        activeOffers: offerCounts.get(organization.id) ?? 0,
        activeNeeds: needCounts.get(organization.id) ?? 0,
      };
    }),
  };
}

/**
 * Detalhe de uma organização para administração. Devolve `null` quando o id
 * não existe para a página responder com 404.
 */
export async function getAdminCompanyDetail(
  db: Db,
  organizationId: string,
): Promise<AdminCompanyDetail | null> {
  const organization = await db.organization.findUnique({
    where: { id: organizationId },
    select: {
      id: true,
      name: true,
      slug: true,
      createdAt: true,
      metadata: true,
      profile: {
        select: {
          description: true,
          website: true,
          city: true,
          region: true,
        },
      },
    },
  });

  if (!organization) {
    return null;
  }

  const [
    contracts,
    memberCount,
    activeOffers,
    activeNeeds,
    acceptedIntroductions,
    feedback,
    recentAcceptedIntroductions,
  ] = await Promise.all([
    db.organizationContract.findMany({
      where: { organizationId },
      orderBy: [{ acceptedAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        termsVersion: true,
        acceptedAt: true,
        acceptedBy: { select: { id: true, name: true } },
        createdAt: true,
        updatedAt: true,
      },
    }),
    db.member.count({ where: { organizationId } }),
    db.offer.count({ where: { organizationId, status: "ACTIVE" } }),
    db.need.count({ where: { organizationId, status: "ACTIVE" } }),
    db.introduction.count({
      where: {
        status: "ACCEPTED",
        OR: [
          { fromOrganizationId: organizationId },
          { toOrganizationId: organizationId },
        ],
      },
    }),
    db.opportunityFeedback.aggregate({
      where: { subjectOrganizationId: organizationId },
      _count: { _all: true },
      _avg: { overall: true },
    }),
    db.introduction.findMany({
      where: {
        status: "ACCEPTED",
        OR: [
          { fromOrganizationId: organizationId },
          { toOrganizationId: organizationId },
        ],
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: ADMIN_COMPANY_RECENT_INTRODUCTIONS,
      select: {
        id: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
  ]);

  const currentContract =
    contracts.find(
      (contract) => contract.termsVersion === CURRENT_TERMS_VERSION,
    ) ?? null;

  return {
    id: organization.id,
    name: organization.name,
    slug: organization.slug,
    createdAt: organization.createdAt,
    metadata: parseMetadata(organization.metadata),
    profile: organization.profile ?? {
      description: null,
      website: null,
      city: null,
      region: null,
    },
    contractStatus: currentContract ? "active" : "not_signed",
    currentTermsVersion: CURRENT_TERMS_VERSION,
    contracts: contracts.map((contract) => ({
      id: contract.id,
      termsVersion: contract.termsVersion,
      acceptedAt: contract.acceptedAt,
      acceptedBy: contract.acceptedBy,
      createdAt: contract.createdAt,
      updatedAt: contract.updatedAt,
      isCurrent: contract.termsVersion === CURRENT_TERMS_VERSION,
    })),
    counts: {
      members: memberCount,
      activeOffers,
      activeNeeds,
      acceptedIntroductions,
      feedbackCount: feedback._count._all,
      feedbackAverage: roundOneDecimal(feedback._avg.overall),
    },
    recentAcceptedIntroductions: recentAcceptedIntroductions.map(
      (introduction) => ({
        id: introduction.id,
        status: introduction.status,
        createdAt: introduction.createdAt,
        updatedAt: introduction.updatedAt,
      }),
    ),
  };
}
