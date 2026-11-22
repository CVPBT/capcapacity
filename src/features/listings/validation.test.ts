import { describe, expect, it } from "vitest";
import { isMissingAttributeValue, validateListingForm } from "./validation";

const definitions = [
  { key: "productionType", dataType: "STRING", isRequired: true },
  { key: "materials", dataType: "ARRAY", isRequired: true },
  { key: "monthlyCapacity", dataType: "INTEGER", isRequired: true },
  { key: "certifications", dataType: "ARRAY", isRequired: false },
];

describe("validação do formulário de publicação", () => {
  it("não devolve erros com os campos obrigatórios preenchidos", () => {
    const errors = validateListingForm({
      categoryId: "cat-1",
      title: "Capacidade CNC",
      attributes: {
        productionType: "CNC",
        materials: ["steel"],
        monthlyCapacity: 0,
      },
      definitions,
    });

    expect(errors).toEqual({});
  });

  it("marca categoria, título e atributos em falta", () => {
    const errors = validateListingForm({
      categoryId: "",
      title: "ab",
      attributes: { materials: [] },
      definitions,
    });

    expect(errors).toEqual({
      categoryId: "required",
      title: "title",
      "attr-productionType": "required",
      "attr-materials": "required",
      "attr-monthlyCapacity": "required",
    });
  });

  it("ignora atributos opcionais e aceita false como valor", () => {
    const errors = validateListingForm({
      categoryId: "cat-1",
      title: "Capacidade CNC",
      attributes: {
        productionType: "CNC",
        materials: ["steel"],
        monthlyCapacity: 1,
        certifications: [],
        temperatureControlled: false,
      },
      definitions: [
        ...definitions,
        {
          key: "temperatureControlled",
          dataType: "BOOLEAN",
          isRequired: true,
        },
      ],
    });

    expect(errors).toEqual({});
  });

  it("considera vazio apenas null, undefined, string vazia e listas vazias", () => {
    expect(isMissingAttributeValue(undefined)).toBe(true);
    expect(isMissingAttributeValue(null)).toBe(true);
    expect(isMissingAttributeValue("")).toBe(true);
    expect(isMissingAttributeValue([])).toBe(true);
    expect(isMissingAttributeValue(false)).toBe(false);
    expect(isMissingAttributeValue(0)).toBe(false);
    expect(isMissingAttributeValue("CNC")).toBe(false);
  });
});
