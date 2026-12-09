import type { AttributeDefinitionLike } from "../category-draft";

// Tipos devolvidos por `admin.categories.list` e usados pelos componentes
// cliente da área de categorias.
export type AdminAttributeDefinition = AttributeDefinitionLike;

export type AdminCategory = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  attributeDefinitions: AdminAttributeDefinition[];
  _count: { offers: number; needs: number };
};
