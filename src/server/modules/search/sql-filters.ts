import { Prisma } from "@/generated/prisma/client";
import type { SearchListingFilters } from "./types";

/**
 * Aliases usados pelas queries de pesquisa. O alias faz parte do SQL gerado,
 * por isso é uma união fechada — nunca vem de input do utilizador.
 */
export type ListingAlias = "o" | "listing";

/**
 * Chaves numéricas usadas para capacidade/área. A lista é constante e o
 * fragmento SQL usa literais (nunca input do utilizador) para que o planner
 * possa casar os índices de expressão criados na migração.
 */
export const CAPACITY_KEYS = [
  "monthlyCapacity",
  "availableArea",
  "capacity",
  "quantity",
  "quantityAvailable",
  "storageCapacity",
  "dailyCapacity",
] as const;

/**
 * Chaves que alimentam o filtro "Tipo". A lista é usada também pelas facetas
 * para dizer à UI qual rótulo de tipo se aplica à categoria.
 */
export const TYPE_KEYS = [
  "productionType",
  "storageType",
  "equipmentType",
] as const;

function attributesSql(alias: ListingAlias): Prisma.Sql {
  return Prisma.sql`${Prisma.raw(alias)}."attributes"`;
}

function organizationIdSql(alias: ListingAlias): Prisma.Sql {
  return Prisma.sql`${Prisma.raw(alias)}."organizationId"`;
}

function numericAttributeSql(
  alias: ListingAlias,
  key: (typeof CAPACITY_KEYS)[number],
): Prisma.Sql {
  const attributes = attributesSql(alias);
  const literal = Prisma.raw(`'${key}'`);

  return Prisma.sql`CASE
    WHEN jsonb_typeof(${attributes}->${literal}) = 'number'
      THEN (${attributes}->>${literal})::numeric
    WHEN (${attributes}->>${literal}) ~ '^[0-9]+([.][0-9]+)?$'
      THEN (${attributes}->>${literal})::numeric
    ELSE NULL
  END`;
}

export function capacityValueSql(alias: ListingAlias): Prisma.Sql {
  return Prisma.sql`COALESCE(${Prisma.join(
    CAPACITY_KEYS.map((key) => numericAttributeSql(alias, key)),
    ", ",
  )})`;
}

/**
 * Condições dos filtros server-side. Todas as comparações são parametrizadas;
 * só os nomes das chaves, aliases e operadores são fragmentos constantes.
 *
 * A mesma função é usada pelo caminho lexical (`repository.ts`) e pelo
 * vetorial (`vector.ts`), para que os dois conjuntos de candidatos respeitem
 * exatamente os mesmos filtros antes da fusão RRF.
 */
export function buildFilterConditions(
  filters: SearchListingFilters,
  alias: ListingAlias,
): Prisma.Sql[] {
  const conditions: Prisma.Sql[] = [];
  const attributes = attributesSql(alias);

  if (filters.region) {
    conditions.push(Prisma.sql`EXISTS (
      SELECT 1
      FROM "company_profiles" p
      WHERE p."organizationId" = ${organizationIdSql(alias)}
        AND p."region" = ${filters.region}
    )`);
  }

  if (filters.type) {
    conditions.push(Prisma.sql`(
      ${attributes}->>'productionType' = ${filters.type}
      OR ${attributes}->>'storageType' = ${filters.type}
      OR ${attributes}->>'equipmentType' = ${filters.type}
    )`);
  }

  if (filters.material) {
    conditions.push(
      Prisma.sql`(${attributes}->'materials') @> ${JSON.stringify([
        filters.material,
      ])}::jsonb`,
    );
  }

  if (filters.minCapacity !== undefined) {
    conditions.push(
      Prisma.sql`${capacityValueSql(alias)} >= ${filters.minCapacity}::numeric`,
    );
  }

  if (filters.certifications && filters.certifications.length > 0) {
    // Certifications live on the company profile (`organization.metadata`).
    // The listing itself no longer carries a duplicated certification array.
    const certifications = filters.certifications.map(
      (certification) => Prisma.sql`${certification}`,
    );

    conditions.push(Prisma.sql`EXISTS (
      SELECT 1
      FROM "organization" cert_org
      WHERE cert_org."id" = ${organizationIdSql(alias)}
        AND COALESCE(
          (
            CASE
              WHEN cert_org."metadata" IS NULL OR btrim(cert_org."metadata") = ''
                THEN '{}'::jsonb
              ELSE cert_org."metadata"::jsonb
            END
          )->'certifications',
          '[]'::jsonb
        ) ?| ARRAY[${Prisma.join(certifications, ", ")}]::text[]
    )`);
  }

  if (filters.temperature) {
    conditions.push(
      Prisma.sql`${attributes}->>'temperatureControlled' = 'true'`,
    );
  }

  if (filters.availability) {
    conditions.push(
      Prisma.sql`${attributes}->>'availability' = ${filters.availability}`,
    );
  }

  return conditions;
}

export function filterClause(
  filters: SearchListingFilters,
  alias: ListingAlias,
): Prisma.Sql {
  const conditions = buildFilterConditions(filters, alias);

  return conditions.length > 0
    ? Prisma.sql`AND ${Prisma.join(conditions, " AND ")}`
    : Prisma.empty;
}

/**
 * The market is for discovering counterparts. When the viewer's active
 * organization is known, its own listings are removed from results, counts
 * and facets.
 */
export function excludeOwnOrganizationSql(
  viewerOrganizationId: string | null | undefined,
  alias: ListingAlias,
): Prisma.Sql {
  if (!viewerOrganizationId) {
    return Prisma.empty;
  }

  return Prisma.sql`AND ${Prisma.raw(alias)}."organizationId" <> ${viewerOrganizationId}`;
}
