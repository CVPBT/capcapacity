/**
 * Pesquisa lexical — contrato público.
 *
 * A pesquisa corre no servidor sobre todo o catálogo `ACTIVE`; os DTOs abaixo
 * são a única projeção que chega ao cliente. Nunca incluir contactos, email,
 * telefone ou `metadata` da organização.
 */

export const SEARCH_KINDS = ["offer", "need"] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

export const SEARCH_SORTS = ["relevance", "recent", "title"] as const;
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

export type SearchListingItem = {
  kind: SearchKind;
  id: string;
  title: string;
  description: string | null;
  attributes: unknown;
  createdAt: Date;
  category: {
    id: string;
    name: string;
    slug: string;
    attributeDefinitions: SearchAttributeDefinition[];
  };
  organization: {
    name: string;
    slug: string;
    profile: { location: string | null } | null;
  };
};

export type SearchListingsPage = {
  items: SearchListingItem[];
  nextCursor: string | null;
};

export type SearchListingsInput = {
  kind: SearchKind;
  q?: string;
  categoryId?: string;
  cursor?: string;
  limit?: number;
  sort?: SearchSort;
};
