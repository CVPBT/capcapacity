import { TRPCError } from "@trpc/server";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import {
  type AvailabilityInput,
  AvailabilityValidationError,
  normalizeAvailability,
} from "@/lib/availability";
import { assertRole } from "@/server/api/trpc";
import { assertListingQuota } from "@/server/modules/billing/limits";
import {
  AttributeValidationError,
  validateAttributes,
} from "@/server/modules/categories/attributes";
import {
  marketOrganizationSelect,
  toMarketOrganization,
} from "@/server/modules/companies/market-profile";
import { enqueueEmbeddingForListing } from "@/server/modules/embeddings/service";
import { getPublicReputations } from "@/server/modules/feedback/service";

export type ListingStatus = "DRAFT" | "ACTIVE" | "PAUSED";

export type CreateListingInput = AvailabilityInput & {
  categoryId: string;
  title: string;
  description?: string;
  attributes?: Record<string, unknown>;
  status?: ListingStatus;
};

export type UpdateListingInput = Partial<CreateListingInput>;

type Db = PrismaClient;

// Projeção pública: o mercado mostra o resumo e os valores dos atributos da
// listagem. Descrição, disponibilidade, website e descrição da empresa ficam
// reservados a quem tem contrato ativo (ver `getOfferById`).
const publicListingSelect = {
  id: true,
  title: true,
  publishedAt: true,
  attributes: true,
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
      attributeDefinitions: {
        select: {
          key: true,
          name: true,
          dataType: true,
          unit: true,
          isRequired: true,
        },
      },
    },
  },
  organization: marketOrganizationSelect,
} as const satisfies Prisma.OfferSelect;

type PublicOfferRow = Prisma.OfferGetPayload<{
  select: typeof publicListingSelect;
}>;

export type PublicOffer = Omit<PublicOfferRow, "organization"> & {
  kind: "offer";
  organization: ReturnType<typeof toMarketOrganization>;
};

function toPublicOffer(
  row: PublicOfferRow,
  organization: ReturnType<typeof toMarketOrganization>,
): PublicOffer {
  return {
    kind: "offer",
    id: row.id,
    title: row.title,
    publishedAt: row.publishedAt,
    attributes: row.attributes,
    category: row.category,
    organization,
  };
}

function assertCanWrite(role: string) {
  assertRole(role, ["owner", "admin", "member"]);
}

function attributesRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function assertValidAttributes(
  definitions: Parameters<typeof validateAttributes>[0],
  attributes: Record<string, unknown>,
  existingAttributes?: Record<string, unknown> | null,
) {
  try {
    return validateAttributes(definitions, attributes, { existingAttributes });
  } catch (error) {
    if (error instanceof AttributeValidationError) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Atributos inválidos",
        cause: error,
      });
    }

    throw error;
  }
}

function normalizeAvailabilityForListing(input: AvailabilityInput) {
  try {
    return normalizeAvailability(input);
  } catch (error) {
    if (error instanceof AvailabilityValidationError) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Disponibilidade inválida",
        cause: error,
      });
    }

    throw error;
  }
}

const AVAILABILITY_INPUT_KEYS = [
  "availabilityType",
  "availableFrom",
  "availableUntil",
  "leadTimeDays",
  "availabilityNote",
] as const;

function hasAvailabilityInput(input: AvailabilityInput): boolean {
  return AVAILABILITY_INPUT_KEYS.some((key) => key in input);
}

async function getCategoryWithDefinitions(db: Db, categoryId: string) {
  const category = await db.category.findUnique({
    where: { id: categoryId },
    include: { attributeDefinitions: true },
  });

  if (!category) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Categoria inválida" });
  }

  return category;
}

export async function createOffer(args: {
  db: Db;
  organizationId: string;
  role: string;
  input: CreateListingInput;
}) {
  const { db, organizationId, role, input } = args;
  assertCanWrite(role);

  const category = await getCategoryWithDefinitions(db, input.categoryId);
  const attributes = assertValidAttributes(
    category.attributeDefinitions,
    input.attributes ?? {},
  );
  const availability = normalizeAvailabilityForListing(input);
  const status = input.status ?? "DRAFT";

  return db.$transaction(async (tx) => {
    // A quota é contada dentro da transação e com a organização bloqueada:
    // duas criações concorrentes serializam e nenhuma ultrapassa o limite.
    await assertListingQuota({ tx, organizationId, kind: "offer" });

    const offer = await tx.offer.create({
      data: {
        organizationId,
        categoryId: category.id,
        title: input.title,
        description: input.description,
        attributes: attributes as Prisma.InputJsonValue,
        status,
        ...availability,
        publishedAt: status === "ACTIVE" ? new Date() : null,
      },
    });

    await enqueueEmbeddingForListing(tx, {
      kind: "offer",
      listingId: offer.id,
      organizationId,
      title: offer.title,
      description: offer.description,
      categoryName: category.name,
      attributes: offer.attributes,
      status: offer.status,
    });

    return offer;
  });
}

export async function updateOffer(args: {
  db: Db;
  organizationId: string;
  role: string;
  offerId: string;
  input: UpdateListingInput;
}) {
  const { db, organizationId, role, offerId, input } = args;
  assertCanWrite(role);

  const existing = await db.offer.findFirst({
    where: { id: offerId, organizationId, deletedAt: null },
    select: {
      id: true,
      categoryId: true,
      title: true,
      description: true,
      attributes: true,
      status: true,
    },
  });

  if (!existing) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  const nextCategoryId = input.categoryId ?? existing.categoryId;
  const category = await getCategoryWithDefinitions(db, nextCategoryId);
  const existingAttributes =
    nextCategoryId === existing.categoryId
      ? attributesRecord(existing.attributes)
      : null;
  const attributes = input.attributes
    ? assertValidAttributes(
        category.attributeDefinitions,
        input.attributes,
        existingAttributes,
      )
    : undefined;
  const nextStatus = input.status ?? existing.status;
  const availability = hasAvailabilityInput(input)
    ? normalizeAvailabilityForListing(input)
    : undefined;

  return db.$transaction(async (tx) => {
    const offer = await tx.offer.update({
      where: { id: offerId },
      data: {
        categoryId: input.categoryId,
        title: input.title,
        description: input.description,
        status: input.status,
        attributes: attributes as Prisma.InputJsonValue | undefined,
        ...availability,
        // Publicar de novo renova a data; manter ACTIVE, pausar ou arquivar
        // preserva a data de publicação original.
        publishedAt:
          nextStatus === "ACTIVE" && existing.status !== "ACTIVE"
            ? new Date()
            : undefined,
      },
    });

    await enqueueEmbeddingForListing(tx, {
      kind: "offer",
      listingId: offer.id,
      organizationId,
      title: offer.title,
      description: offer.description,
      categoryName: category.name,
      attributes: offer.attributes,
      status: offer.status,
    });

    return offer;
  });
}

export async function archiveOffer(args: {
  db: Db;
  organizationId: string;
  role: string;
  offerId: string;
}) {
  const { db, organizationId, role, offerId } = args;
  assertCanWrite(role);

  const existing = await db.offer.findFirst({
    where: { id: offerId, organizationId, deletedAt: null },
    select: { id: true, title: true },
  });

  if (!existing) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  return db.$transaction(async (tx) => {
    const offer = await tx.offer.update({
      where: { id: offerId },
      data: { status: "ARCHIVED" },
    });

    await enqueueEmbeddingForListing(tx, {
      kind: "offer",
      listingId: offer.id,
      organizationId,
      title: offer.title,
      status: offer.status,
    });

    return offer;
  });
}

/**
 * Soft delete de uma oferta arquivada. O registo e as relações (matches,
 * introduções, deals) mantêm-se; apenas deixa de aparecer na lista da empresa.
 */
export async function deleteArchivedOffer(args: {
  db: Db;
  organizationId: string;
  role: string;
  offerId: string;
}) {
  const { db, organizationId, role, offerId } = args;
  assertCanWrite(role);

  const existing = await db.offer.findFirst({
    where: { id: offerId, organizationId, deletedAt: null },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new TRPCError({ code: "NOT_FOUND" });
  }

  if (existing.status !== "ARCHIVED") {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Apenas publicações arquivadas podem ser eliminadas.",
    });
  }

  return db.offer.update({
    where: { id: offerId },
    data: { deletedAt: new Date() },
    select: { id: true, deletedAt: true },
  });
}

export function listMineOffers(args: { db: Db; organizationId: string }) {
  return args.db.offer.findMany({
    where: { organizationId: args.organizationId, deletedAt: null },
    include: {
      category: {
        select: {
          name: true,
          slug: true,
          attributeDefinitions: {
            select: {
              key: true,
              name: true,
              dataType: true,
              unit: true,
              isRequired: true,
            },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function listPublicOffers(args: {
  db: Db;
  categoryId?: string;
  cursor?: string;
  limit: number;
  viewerOrganizationId?: string | null;
}) {
  const { db, categoryId, cursor, limit } = args;

  const items = await db.offer.findMany({
    where: { status: "ACTIVE", ...(categoryId ? { categoryId } : {}) },
    select: publicListingSelect,
    orderBy: [{ publishedAt: { sort: "desc", nulls: "last" } }, { id: "asc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const visible = items.filter((item) => item.organization !== null);
  const next = visible.length > limit ? visible[limit] : undefined;
  const page = visible.slice(0, limit);
  const reputations = await getPublicReputations(
    db,
    page.map((item) => item.organization.id),
  );

  return {
    items: page.map((item) =>
      toPublicOffer(
        item,
        toMarketOrganization(
          item.organization,
          reputations.get(item.organization.id),
        ),
      ),
    ),
    nextCursor: next?.id ?? null,
  };
}

export async function getPublicOfferById(args: {
  db: Db;
  id: string;
  viewerOrganizationId?: string | null;
}) {
  const offer = await args.db.offer.findFirst({
    where: { id: args.id, status: "ACTIVE" },
    select: publicListingSelect,
  });

  if (!offer?.organization) {
    return null;
  }

  const reputations = await getPublicReputations(args.db, [
    offer.organization.id,
  ]);

  return toPublicOffer(
    offer,
    toMarketOrganization(
      offer.organization,
      reputations.get(offer.organization.id),
    ),
  );
}

export async function getOfferById(args: {
  db: Db;
  id: string;
  viewerOrganizationId?: string | null;
}) {
  const offer = await args.db.offer.findFirst({
    where: { id: args.id, status: "ACTIVE" },
    include: {
      category: {
        select: {
          name: true,
          slug: true,
          attributeDefinitions: {
            select: {
              key: true,
              name: true,
              dataType: true,
              unit: true,
              isRequired: true,
              sortOrder: true,
            },
          },
        },
      },
      organization: marketOrganizationSelect,
    },
  });

  if (!offer) {
    return null;
  }

  const reputations = await getPublicReputations(args.db, [
    offer.organization.id,
  ]);

  return {
    ...offer,
    organization: toMarketOrganization(
      offer.organization,
      reputations.get(offer.organization.id),
    ),
  };
}

export function getOfferForOrganization(args: {
  db: Db;
  organizationId: string;
  offerId: string;
}) {
  return args.db.offer.findFirst({
    where: {
      id: args.offerId,
      organizationId: args.organizationId,
      deletedAt: null,
    },
  });
}
