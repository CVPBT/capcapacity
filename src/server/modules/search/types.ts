/**
 * Pesquisa lexical — contrato público.
 *
 * A pesquisa corre no servidor sobre todo o catálogo `ACTIVE`; os DTOs abaixo
 * são a única projeção que chega ao cliente. Nunca incluir contactos, email,
 * telefone ou `metadata` da organização. Os valores dos atributos são públicos;
 * a identidade da empresa segue a regra de contrato ativo.
 */

import type { MarketOrganization } from "@/server/modules/companies/market-profile";
import type { PublicReputation } from "@/server/modules/feedback/service";

export const SEARCH_KINDS = ["offer", "need"] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export const SEARCH_SORTS = [
  "relevance",
  "recent",
  "title",
  "capacity",
] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export const SEARCH_MAX_OFFSET = 200;
export const SEARCH_DEFAULT_LIMIT = 20;
export const SEARCH_MAX_LIMIT = 50;

export type SearchAttributeDefinition = {
  key: string;
  name: string;
  dataType: string;
  unit: string | null;
  isRequired: boolean;
};

/**
 * Filtros JSONB/perfil aceites pelo servidor.
 *
 * `type` abrange `productionType`, `storageType` e `equipmentType`; um valor
 * que não exista numa categoria simplesmente não corresponde a essa listagem.
 * `certifications` usa semântica "qualquer uma das selecionadas".
 */
export type SearchListingFilters = {
  /** ISO 3166-2 region code, matched exactly. */
  region?: string;
  type?: string;
  material?: string;
  minCapacity?: number;
  certifications?: string[];
  temperature?: boolean;
  availability?: string;
};

export type SearchListingItem = {
  kind: SearchKind;
  id: string;
  title: string;
  publishedAt: Date | null;
  /**
   * Attribute values are public: they describe the listing, not the company.
   * The market card formats them with the category definitions.
   */
  attributes: unknown;
  category: {
    id: string;
    name: string;
    slug: string;
    attributeDefinitions: SearchAttributeDefinition[];
  };
  organization: MarketOrganization;
  /** Agregado público; nunca inclui autores, comentários ou avaliações. */
  reputation: PublicReputation;
};

export type SearchFacetValue = {
  value: string;
  count: number;
};

export type SearchCategoryFacet = {
  id: string;
  name: string;
  slug: string;
  count: number;
};

/**
 * Facetas calculadas sobre o catálogo `ACTIVE`.
 *
 * Decisão: só o filtro de categoria limita as facetas. `q` e os restantes
 * filtros não as limitam, para que as opções continuem estáveis enquanto o
 * utilizador combina filtros (e não desapareçam ao selecionar a primeira).
 */
export type SearchFacets = {
  categories: SearchCategoryFacet[];
  regions: SearchFacetValue[];
  types: SearchFacetValue[];
  materials: SearchFacetValue[];
  certifications: SearchFacetValue[];
  availability: SearchFacetValue[];
};

export type SearchListingsPage = {
  items: SearchListingItem[];
  nextCursor: string | null;
  /** Total de listagens `ACTIVE` que correspondem à pesquisa e aos filtros. */
  total: number;
  facets: SearchFacets;
};

export type SearchListingsInput = {
  kind: SearchKind;
  q?: string;
  categoryId?: string;
  cursor?: string;
  limit?: number;
  sort?: SearchSort;
} & SearchListingFilters;

export function emptySearchFacets(): SearchFacets {
  return {
    categories: [],
    regions: [],
    types: [],
    materials: [],
    certifications: [],
    availability: [],
  };
}
