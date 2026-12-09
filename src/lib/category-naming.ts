// Normalização partilhada entre o formulário de administração e os schemas
// do servidor. Funções puras, sem dependências, para poderem correr no cliente.

export function normalizeCategorySlug(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

// Converte "Tipo de produção", "tipo_de_producao" ou "TipoDeProdução" em
// `tipoDeProducao`, preservando camelCase já existente.
export function normalizeAttributeKey(value: string): string {
  const cleaned = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim();

  if (!cleaned) return "";

  const [first, ...rest] = cleaned.split(/\s+/);
  const head = `${first.charAt(0).toLowerCase()}${first.slice(1)}`;
  const tail = rest
    .map((part) => {
      const lower = part.toLowerCase();
      return `${lower.charAt(0).toUpperCase()}${lower.slice(1)}`;
    })
    .join("");

  return `${head}${tail}`.slice(0, 60);
}
