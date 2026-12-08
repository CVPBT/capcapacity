import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPrisma } from "@/server/db/client";
import { CURRENT_TERMS_VERSION } from "@/server/modules/contracts/service";
import { getAdminCompanyDetail, listAdminCompanies } from "./companies";

const db = getPrisma();
const organizationIds: string[] = [];
const userIds: string[] = [];
const categoryIds: string[] = [];
const runId = randomUUID().slice(0, 8);

let categoryId: string;
let alpha: OrganizationFixture;
let beta: OrganizationFixture;

type OrganizationFixture = {
  id: string;
  name: string;
  slug: string;
  signerId: string;
  signerName: string;
  contact: { name: string; email: string; phone: string };
};

const secretMessage = `MENSAGEM CONFIDENCIAL ${runId}`;
const secretRequestMessage = `PEDIDO CONFIDENCIAL ${runId}`;

async function createOrganization(args: {
  label: string;
  termsVersion?: string;
  metadata?: Record<string, unknown>;
  profile?: {
    description: string;
    website: string;
    city: string;
    region: string;
  };
  extraMembers?: number;
}): Promise<OrganizationFixture> {
  const id = randomUUID();
  const signerId = randomUUID();
  const name = `Empresa ${args.label} ${runId}`;
  const slug = `empresa-${args.label.toLowerCase()}-${id}`;
  const signerName = `Signatário ${args.label}`;
  const contact = {
    name: `Contacto ${args.label}`,
    email: `contacto-${args.label.toLowerCase()}-${id.slice(0, 8)}@example.com`,
    phone: `91000${id.slice(0, 4)}`,
  };

  await db.user.create({
    data: {
      id: signerId,
      name: signerName,
      email: `signer-${signerId}@test.local`,
    },
  });

  await db.organization.create({
    data: {
      id,
      name,
      slug,
      metadata: args.metadata ? JSON.stringify(args.metadata) : null,
      ...(args.profile ? { profile: { create: args.profile } } : {}),
    },
  });

  await db.member.create({
    data: {
      id: randomUUID(),
      organizationId: id,
      userId: signerId,
      role: "owner",
    },
  });

  for (let index = 0; index < (args.extraMembers ?? 0); index += 1) {
    const memberUserId = randomUUID();

    await db.user.create({
      data: {
        id: memberUserId,
        name: `Membro ${args.label} ${index + 1}`,
        email: `member-${memberUserId}@test.local`,
      },
    });
    await db.member.create({
      data: {
        id: randomUUID(),
        organizationId: id,
        userId: memberUserId,
        role: "member",
      },
    });
    userIds.push(memberUserId);
  }

  if (args.termsVersion) {
    await db.organizationContract.create({
      data: {
        organizationId: id,
        termsVersion: args.termsVersion,
        acceptedByUserId: signerId,
      },
    });
  }

  organizationIds.push(id);
  userIds.push(signerId);

  return { id, name, slug, signerId, signerName, contact };
}

beforeAll(async () => {
  const category = await db.category.create({
    data: {
      name: `Categoria admin empresas ${runId}`,
      slug: `admin-companies-${runId}`,
    },
    select: { id: true },
  });

  categoryId = category.id;
  categoryIds.push(category.id);

  alpha = await createOrganization({
    label: "Alfa",
    termsVersion: CURRENT_TERMS_VERSION,
    extraMembers: 1,
    metadata: {
      sector: "Metalurgia",
      companySize: "51-200",
      certifications: ["ISO 9001", "AS9100"],
      contactName: "Contacto reservado Alfa",
      contactEmail: `reservado-alfa-${runId}@example.com`,
      contactPhone: `91999${runId.slice(0, 3)}`,
      nif: `NIF-${runId}`,
      cae: `CAE-${runId}`,
    },
    profile: {
      description: "Empresa de teste do painel de administração.",
      website: "https://alfa.example.com",
      city: "Porto",
      region: "PT-13",
    },
  });

  beta = await createOrganization({
    label: "Beta",
    termsVersion: "terms-2024-01",
    metadata: {
      sector: "Armazenagem",
      companySize: "11-50",
    },
  });

  await db.offer.createMany({
    data: [
      {
        organizationId: alpha.id,
        categoryId,
        title: `Oferta ativa ${runId}`,
        status: "ACTIVE",
      },
      {
        organizationId: alpha.id,
        categoryId,
        title: `Oferta rascunho ${runId}`,
        status: "DRAFT",
      },
      {
        organizationId: beta.id,
        categoryId,
        title: `Oferta beta ${runId}`,
        status: "ACTIVE",
      },
    ],
  });

  await db.need.createMany({
    data: [
      {
        organizationId: alpha.id,
        categoryId,
        title: `Necessidade ativa ${runId}`,
        status: "ACTIVE",
      },
      {
        organizationId: alpha.id,
        categoryId,
        title: `Necessidade em pausa ${runId}`,
        status: "PAUSED",
      },
    ],
  });

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const alphaOffer = await db.offer.findFirst({
    where: { organizationId: alpha.id, status: "ACTIVE" },
    select: { id: true },
  });

  if (!alphaOffer) {
    throw new Error("oferta de teste em falta");
  }

  const acceptedFromAlpha = await db.introduction.create({
    data: {
      offerId: alphaOffer.id,
      fromOrganizationId: alpha.id,
      toOrganizationId: beta.id,
      requestedByUserId: alpha.signerId,
      message: secretMessage,
      status: "ACCEPTED",
      fromTermsAcceptedAt: new Date(),
      toTermsAcceptedAt: new Date(),
      fromTermsVersion: CURRENT_TERMS_VERSION,
      toTermsVersion: CURRENT_TERMS_VERSION,
      contactRevealedAt: new Date(),
      expiresAt,
    },
    select: { id: true },
  });

  const acceptedFromBeta = await db.introduction.create({
    data: {
      offerId: alphaOffer.id,
      fromOrganizationId: beta.id,
      toOrganizationId: alpha.id,
      requestedByUserId: beta.signerId,
      status: "ACCEPTED",
      fromTermsAcceptedAt: new Date(),
      toTermsAcceptedAt: new Date(),
      fromTermsVersion: CURRENT_TERMS_VERSION,
      toTermsVersion: CURRENT_TERMS_VERSION,
      contactRevealedAt: new Date(),
      expiresAt,
    },
    select: { id: true },
  });

  await db.introduction.create({
    data: {
      offerId: alphaOffer.id,
      fromOrganizationId: beta.id,
      toOrganizationId: alpha.id,
      requestedByUserId: beta.signerId,
      message: secretRequestMessage,
      status: "REQUESTED",
      expiresAt,
    },
  });

  await db.opportunityFeedback.createMany({
    data: [
      {
        introductionId: acceptedFromAlpha.id,
        authorOrganizationId: beta.id,
        subjectOrganizationId: alpha.id,
        overall: 4,
      },
      {
        introductionId: acceptedFromBeta.id,
        authorOrganizationId: beta.id,
        subjectOrganizationId: alpha.id,
        overall: 2,
      },
    ],
  });
});

afterAll(async () => {
  await db.opportunityFeedback.deleteMany({
    where: {
      OR: [
        { subjectOrganizationId: { in: organizationIds } },
        { authorOrganizationId: { in: organizationIds } },
      ],
    },
  });
  await db.introduction.deleteMany({
    where: {
      OR: [
        { fromOrganizationId: { in: organizationIds } },
        { toOrganizationId: { in: organizationIds } },
      ],
    },
  });
  await db.offer.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.need.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.organizationContract.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.member.deleteMany({
    where: { organizationId: { in: organizationIds } },
  });
  await db.organization.deleteMany({
    where: { id: { in: organizationIds } },
  });
  await db.user.deleteMany({ where: { id: { in: userIds } } });
  await db.category.deleteMany({ where: { id: { in: categoryIds } } });
});

describe("listagem administrativa de empresas", () => {
  it("devolve contrato atual, agregados e nenhum contacto", async () => {
    const result = await listAdminCompanies({ db, query: runId, pageSize: 10 });

    expect(result.total).toBe(2);
    expect(result.currentTermsVersion).toBe(CURRENT_TERMS_VERSION);

    const alphaItem = result.items.find((item) => item.id === alpha.id);
    const betaItem = result.items.find((item) => item.id === beta.id);

    expect(alphaItem).toMatchObject({
      id: alpha.id,
      name: alpha.name,
      slug: alpha.slug,
      metadata: { sector: "Metalurgia", companySize: "51-200" },
      contractStatus: "active",
      memberCount: 2,
      activeOffers: 1,
      activeNeeds: 1,
    });
    expect(alphaItem?.contract).toMatchObject({
      termsVersion: CURRENT_TERMS_VERSION,
      acceptedBy: { id: alpha.signerId, name: alpha.signerName },
    });
    expect(alphaItem?.contract?.acceptedAt).toBeInstanceOf(Date);

    expect(betaItem).toMatchObject({
      id: beta.id,
      contractStatus: "not_signed",
      contract: null,
      memberCount: 1,
      activeOffers: 1,
      activeNeeds: 0,
    });

    const serialized = JSON.stringify(result);

    expect(serialized).not.toContain(alpha.contact.name);
    expect(serialized).not.toContain(alpha.contact.email);
    expect(serialized).not.toContain(alpha.contact.phone);
    expect(serialized).not.toContain(`NIF-${runId}`);
    expect(serialized).not.toContain(`CAE-${runId}`);
    expect(serialized).not.toContain("contactEmail");
    expect(serialized).not.toContain("contactPhone");
    expect(serialized).not.toContain('metadata":"');
  });

  it("pesquisa por nome ou slug sem distinguir maiúsculas", async () => {
    const byName = await listAdminCompanies({
      db,
      query: alpha.name.toUpperCase(),
    });
    expect(byName.items.map((item) => item.id)).toEqual([alpha.id]);

    const bySlug = await listAdminCompanies({ db, query: beta.slug });
    expect(bySlug.items.map((item) => item.id)).toEqual([beta.id]);
  });

  it("pagina e limita a página pedida ao intervalo válido", async () => {
    const first = await listAdminCompanies({
      db,
      query: runId,
      page: 1,
      pageSize: 1,
    });

    expect(first).toMatchObject({
      total: 2,
      page: 1,
      pageSize: 1,
      totalPages: 2,
    });
    expect(first.items).toHaveLength(1);
    expect(first.items[0]?.id).toBe(alpha.id);

    const second = await listAdminCompanies({
      db,
      query: runId,
      page: 2,
      pageSize: 1,
    });
    expect(second.page).toBe(2);
    expect(second.items.map((item) => item.id)).toEqual([beta.id]);

    const outOfRange = await listAdminCompanies({
      db,
      query: runId,
      page: 99,
      pageSize: 1,
    });
    expect(outOfRange.page).toBe(2);
    expect(outOfRange.items.map((item) => item.id)).toEqual([beta.id]);
  });
});

describe("detalhe administrativo de empresa", () => {
  it("inclui perfil, histórico de contratos, contagens e introduções sem conteúdo", async () => {
    const detail = await getAdminCompanyDetail(db, alpha.id);

    expect(detail).not.toBeNull();
    if (!detail) {
      throw new Error("detalhe da empresa em falta");
    }

    expect(detail).toMatchObject({
      id: alpha.id,
      name: alpha.name,
      slug: alpha.slug,
      contractStatus: "active",
      currentTermsVersion: CURRENT_TERMS_VERSION,
      profile: {
        description: "Empresa de teste do painel de administração.",
        website: "https://alfa.example.com",
        city: "Porto",
        region: "PT-13",
      },
      metadata: {
        sector: "Metalurgia",
        companySize: "51-200",
        certifications: ["ISO 9001", "AS9100"],
      },
      counts: {
        members: 2,
        activeOffers: 1,
        activeNeeds: 1,
        acceptedIntroductions: 2,
        feedbackCount: 2,
        feedbackAverage: 3,
      },
    });

    expect(detail.contracts).toHaveLength(1);
    expect(detail.contracts[0]).toMatchObject({
      termsVersion: CURRENT_TERMS_VERSION,
      acceptedBy: { id: alpha.signerId, name: alpha.signerName },
      isCurrent: true,
    });
    expect(detail.contracts[0]?.acceptedAt).toBeInstanceOf(Date);

    expect(detail.recentAcceptedIntroductions).toHaveLength(2);
    expect(
      detail.recentAcceptedIntroductions.every(
        (introduction) => introduction.status === "ACCEPTED",
      ),
    ).toBe(true);
    expect(
      Object.keys(detail.recentAcceptedIntroductions[0] ?? {}).sort(),
    ).toEqual(["createdAt", "id", "status", "updatedAt"]);

    const serialized = JSON.stringify(detail);

    expect(serialized).not.toContain(alpha.contact.name);
    expect(serialized).not.toContain(alpha.contact.email);
    expect(serialized).not.toContain(alpha.contact.phone);
    expect(serialized).not.toContain(secretMessage);
    expect(serialized).not.toContain(secretRequestMessage);
    expect(serialized).not.toContain("contactEmail");
    expect(serialized).not.toContain("contactPhone");
    expect(serialized).not.toContain("message");
  });

  it("marca como pendente um contrato de uma versão anterior", async () => {
    const detail = await getAdminCompanyDetail(db, beta.id);

    expect(detail?.contractStatus).toBe("not_signed");
    expect(detail?.contracts).toHaveLength(1);
    expect(detail?.contracts[0]).toMatchObject({
      termsVersion: "terms-2024-01",
      isCurrent: false,
    });
    expect(detail?.counts.members).toBe(1);
    expect(detail?.counts.acceptedIntroductions).toBe(2);
  });

  it("devolve null para uma empresa inexistente", async () => {
    await expect(getAdminCompanyDetail(db, randomUUID())).resolves.toBeNull();
  });
});
