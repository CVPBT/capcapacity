import { describe, expect, it } from "vitest";
import {
  type AttributeLike,
  attributeLabel,
  attributeOptions,
  isAttributeVisible,
  parseShowWhen,
  sortAttributeDefinitions,
} from "./listing-attributes";

function definition(
  overrides: Partial<AttributeLike> &
    Pick<AttributeLike, "key" | "name" | "dataType" | "isRequired">,
): AttributeLike {
  return { ...overrides };
}

describe("parseShowWhen", () => {
  it("ignora valores que não são um objeto com key", () => {
    expect(parseShowWhen(undefined)).toBeNull();
    expect(parseShowWhen(null)).toBeNull();
    expect(parseShowWhen("temperatureControlled")).toBeNull();
    expect(parseShowWhen([{ key: "a", equals: true }])).toBeNull();
    expect(parseShowWhen({})).toBeNull();
    expect(parseShowWhen({ key: "" })).toBeNull();
    expect(parseShowWhen({ key: "   " })).toBeNull();
    expect(parseShowWhen({ key: 42, equals: true })).toBeNull();
  });

  it("exige um equals primitivo ou uma lista não vazia de primitivos", () => {
    expect(parseShowWhen({ key: "storageType" })).toBeNull();
    expect(parseShowWhen({ key: "storageType", equals: null })).toBeNull();
    expect(parseShowWhen({ key: "storageType", equals: [] })).toBeNull();
    expect(
      parseShowWhen({ key: "storageType", equals: ["Paletes", null] }),
    ).toBeNull();
    expect(
      parseShowWhen({ key: "storageType", equals: { value: "Paletes" } }),
    ).toBeNull();
  });

  it("aceita string, número, booleano e listas de primitivos", () => {
    expect(parseShowWhen({ key: "storageType", equals: "Paletes" })).toEqual({
      key: "storageType",
      equals: "Paletes",
    });
    expect(parseShowWhen({ key: "temperatureMax", equals: 0 })).toEqual({
      key: "temperatureMax",
      equals: 0,
    });
    expect(
      parseShowWhen({ key: "temperatureControlled", equals: true }),
    ).toEqual({ key: "temperatureControlled", equals: true });
    expect(
      parseShowWhen({
        key: "storageType",
        equals: ["Paletes", "Contentores"],
      }),
    ).toEqual({ key: "storageType", equals: ["Paletes", "Contentores"] });
  });
});

describe("isAttributeVisible", () => {
  it("mostra campos sem condição", () => {
    expect(isAttributeVisible({ showWhen: null }, {})).toBe(true);
    expect(
      isAttributeVisible({ showWhen: { key: "unknown" } }, { unknown: 1 }),
    ).toBe(true);
  });

  it("compara valores primitivos com igualdade estrita", () => {
    const controlled = {
      showWhen: { key: "temperatureControlled", equals: true },
    };

    expect(
      isAttributeVisible(controlled, { temperatureControlled: true }),
    ).toBe(true);
    expect(
      isAttributeVisible(controlled, { temperatureControlled: false }),
    ).toBe(false);
    expect(
      isAttributeVisible(controlled, { temperatureControlled: "true" }),
    ).toBe(false);
  });

  it("trata false e 0 como valores preenchidos", () => {
    expect(
      isAttributeVisible(
        { showWhen: { key: "temperatureControlled", equals: false } },
        { temperatureControlled: false },
      ),
    ).toBe(true);
    expect(
      isAttributeVisible(
        { showWhen: { key: "temperatureMin", equals: 0 } },
        { temperatureMin: 0 },
      ),
    ).toBe(true);
  });

  it("esconde quando o valor está ausente, vazio ou é diferente", () => {
    const condition = {
      showWhen: { key: "storageType", equals: "Paletes" },
    };

    expect(isAttributeVisible(condition, {})).toBe(false);
    expect(isAttributeVisible(condition, { storageType: null })).toBe(false);
    expect(isAttributeVisible(condition, { storageType: "" })).toBe(false);
    expect(isAttributeVisible(condition, { storageType: "Armazém seco" })).toBe(
      false,
    );
  });

  it("aceita qualquer valor da lista", () => {
    const condition = {
      showWhen: {
        key: "storageType",
        equals: ["Paletes", "Contentores"],
      },
    };

    expect(isAttributeVisible(condition, { storageType: "Contentores" })).toBe(
      true,
    );
    expect(isAttributeVisible(condition, { storageType: "Outdoor" })).toBe(
      false,
    );
  });

  it("nunca esconde campos com showWhen malformado", () => {
    expect(
      isAttributeVisible(
        { showWhen: { key: "storageType", equals: [] } },
        { storageType: "Paletes" },
      ),
    ).toBe(true);
    expect(
      isAttributeVisible({ showWhen: "invalido" }, { storageType: "Paletes" }),
    ).toBe(true);
  });
});

describe("attributeOptions", () => {
  it("devolve lista vazia sem regras ou sem options", () => {
    expect(attributeOptions({ validationRules: null })).toEqual([]);
    expect(attributeOptions({ validationRules: undefined })).toEqual([]);
    expect(attributeOptions({ validationRules: "m²" })).toEqual([]);
    expect(attributeOptions({ validationRules: [] })).toEqual([]);
    expect(attributeOptions({ validationRules: {} })).toEqual([]);
    expect(attributeOptions({ validationRules: { options: "m²" } })).toEqual(
      [],
    );
    expect(attributeOptions({ validationRules: { options: [] } })).toEqual([]);
  });

  it("preserva a ordem e apenas valores primitivos", () => {
    expect(
      attributeOptions({
        validationRules: {
          options: [
            "Armazém seco",
            42,
            true,
            null,
            { label: "Paletes" },
            ["Contentores"],
            "Outdoor",
          ],
        },
      }),
    ).toEqual(["Armazém seco", 42, true, "Outdoor"]);
  });
});

describe("attributeLabel", () => {
  it("usa o label específico de cada kind", () => {
    const capacity = definition({
      key: "availableArea",
      name: "Área disponível",
      dataType: "NUMBER",
      isRequired: true,
      offerLabel: "Capacidade disponível",
      needLabel: "Capacidade necessária",
    });

    expect(attributeLabel(capacity, "offer")).toBe("Capacidade disponível");
    expect(attributeLabel(capacity, "need")).toBe("Capacidade necessária");
  });

  it("cai para o name quando o label específico falta ou está vazio", () => {
    const base = definition({
      key: "certifications",
      name: "Certificações",
      dataType: "ARRAY",
      isRequired: false,
    });

    expect(attributeLabel(base, "offer")).toBe("Certificações");
    expect(attributeLabel(base, "need")).toBe("Certificações");
    expect(
      attributeLabel({ ...base, offerLabel: "   ", needLabel: null }, "offer"),
    ).toBe("Certificações");
    expect(
      attributeLabel({ ...base, offerLabel: null, needLabel: "" }, "need"),
    ).toBe("Certificações");
  });

  it("não reutiliza o label do outro kind", () => {
    const onlyOfferLabel = definition({
      key: "availableArea",
      name: "Capacidade",
      dataType: "NUMBER",
      isRequired: true,
      offerLabel: "Capacidade disponível",
    });

    expect(attributeLabel(onlyOfferLabel, "offer")).toBe(
      "Capacidade disponível",
    );
    expect(attributeLabel(onlyOfferLabel, "need")).toBe("Capacidade");
  });

  it("remove espaços em volta do label específico", () => {
    const padded = definition({
      key: "storageType",
      name: "Tipo de armazenagem",
      dataType: "STRING",
      isRequired: true,
      offerLabel: "  Tipo de armazenagem  ",
    });

    expect(attributeLabel(padded, "offer")).toBe("Tipo de armazenagem");
  });
});

describe("sortAttributeDefinitions", () => {
  function sortable(key: string, name: string, sortOrder?: number | null) {
    return definition({
      key,
      name,
      dataType: "STRING",
      isRequired: false,
      sortOrder,
    });
  }

  it("ordena por sortOrder crescente, tratando null/undefined como 0", () => {
    const sorted = sortAttributeDefinitions([
      sortable("comercial", "Comercial", 80),
      sortable("essencial", "Essencial", 10),
      sortable("semOrdem", "Sem ordem", undefined),
      sortable("capacidade", "Capacidade", 20),
      sortable("zero", "Zero", 0),
      sortable("negativo", "Negativo", -5),
    ]);

    expect(sorted.map((entry) => entry.key)).toEqual([
      "negativo",
      "semOrdem",
      "zero",
      "essencial",
      "capacidade",
      "comercial",
    ]);
  });

  it("desempata pelo nome em pt", () => {
    const sorted = sortAttributeDefinitions([
      sortable("certifications", "Certificações", 10),
      sortable("availableArea", "Capacidade", 10),
      sortable("storageType", "Armazenagem", 10),
    ]);

    expect(sorted.map((entry) => entry.key)).toEqual([
      "storageType",
      "availableArea",
      "certifications",
    ]);
  });

  it("não altera a lista original", () => {
    const original = [sortable("b", "Beta", 20), sortable("a", "Alfa", 10)];
    const snapshot = [...original];

    const sorted = sortAttributeDefinitions(original);

    expect(original).toEqual(snapshot);
    expect(sorted).not.toBe(original);
    expect(sorted.map((entry) => entry.key)).toEqual(["a", "b"]);
  });
});
