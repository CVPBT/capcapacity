/**
 * Sinónimos de pesquisa (Fase 0).
 *
 * A expansão é conservadora: cada token original é mantido e recebe termos
 * relacionados do mesmo grupo. O construtor de query combina os grupos com AND,
 * pelo que adicionar sinónimos aumenta o recall sem transformar a pesquisa numa
 * disjunção de tudo.
 *
 * As chaves dos grupos já estão normalizadas (minúsculas, sem acentos).
 */

const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  // Cadeia de frio / armazenagem frigorífica.
  [
    "frigorifico",
    "frigorifica",
    "frigorificado",
    "refrigeracao",
    "refrigerado",
    "congelacao",
    "congelado",
    "frio",
  ],
  // Armazenagem genérica.
  ["armazem", "armazenagem", "armazenamento", "deposito", "storage"],
  // Embalagem / co-packing.
  [
    "embalagem",
    "embalagens",
    "embalar",
    "embalado",
    "copacking",
    "packing",
    "acondicionamento",
  ],
  // Usinagem / maquinação.
  [
    "usinagem",
    "maquinacao",
    "maquinagem",
    "fresagem",
    "torneamento",
    "maquinar",
    "cnc",
  ],
  // Produção e fabrico.
  ["fabrico", "fabricacao", "producao", "produzir", "manufactura"],
  // Equipamento e aluguer.
  ["equipamento", "maquina", "maquinaria", "aluguer", "arrendamento"],
  // Logística.
  ["transporte", "logistica", "distribuicao", "expedicao", "entrega"],
  // Qualidade.
  ["certificacao", "certificacoes", "certificado", "iso", "ifs"],
  // Oferta / disponibilidade.
  ["oferta", "ofertas", "disponivel", "disponibilidade", "capacidade"],
  // Procura / necessidade.
  ["necessidade", "necessidades", "procura", "demanda", "preciso"],
];

/**
 * Sinónimos adicionais por categoria (slug). Aplicados apenas quando o filtro
 * de categoria está ativo, para não alargar pesquisas globais sem contexto.
 */
const CATEGORY_SYNONYM_GROUPS: Record<string, readonly (readonly string[])[]> =
  {
    "producao-cnc": [
      [
        "usinagem",
        "maquinacao",
        "maquinagem",
        "fresagem",
        "torneamento",
        "cnc",
      ],
      ["metal", "metais", "metalica", "aco", "aluminio", "inox"],
    ],
    armazenagem: [
      ["armazem", "armazenagem", "armazenamento", "deposito", "storage"],
      [
        "frigorifico",
        "frigorifica",
        "frigorificado",
        "refrigeracao",
        "congelacao",
        "frio",
      ],
    ],
    equipamento: [
      ["equipamento", "maquina", "maquinaria", "aluguer", "arrendamento"],
    ],
  };

function singularCandidates(token: string): string[] {
  const candidates = [token];

  if (token.endsWith("oes") && token.length > 4) {
    candidates.push(`${token.slice(0, -3)}ao`);
  }

  if (token.endsWith("es") && token.length > 4) {
    candidates.push(token.slice(0, -2));
  }

  if (token.endsWith("s") && token.length > 3) {
    candidates.push(token.slice(0, -1));
  }

  return candidates;
}

function findGroup(
  token: string,
  groups: readonly (readonly string[])[],
): readonly string[] | null {
  for (const candidate of singularCandidates(token)) {
    const group = groups.find((entry) => entry.includes(candidate));

    if (group) {
      return group;
    }
  }

  return null;
}

/**
 * Devolve os termos relacionados de um token, sem o próprio token.
 * O resultado está limitado para manter o `tsquery` previsível.
 */
export function relatedTermsFor(
  token: string,
  categorySlug?: string | null,
): string[] {
  const groups = categorySlug
    ? [...SYNONYM_GROUPS, ...(CATEGORY_SYNONYM_GROUPS[categorySlug] ?? [])]
    : SYNONYM_GROUPS;

  const related = new Set<string>();

  for (const candidate of singularCandidates(token)) {
    const group = findGroup(candidate, groups);

    if (!group) {
      continue;
    }

    for (const term of group) {
      if (term !== token) {
        related.add(term);
      }
    }
  }

  return [...related].slice(0, 8);
}

export const __test = {
  SYNONYM_GROUPS,
  CATEGORY_SYNONYM_GROUPS,
};
