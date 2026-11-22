import { describe, expect, it } from "vitest";
import {
  buildEmbeddingText,
  formatPublicAttributes,
  redactPII,
} from "@/server/modules/embeddings/text";

const model = "multilingual-e5-small";
const modelRevision = "test-revision-v1";

function build(overrides?: Partial<Parameters<typeof buildEmbeddingText>[0]>) {
  return buildEmbeddingText({
    title: "Armazém frigorífico",
    description: "Câmara frigorífica para paletes.",
    categoryName: "Armazenagem",
    attributes: { storageType: "Temperatura controlada", capacity: 200 },
    model,
    modelRevision,
    ...overrides,
  });
}

describe("buildEmbeddingText", () => {
  it("usa o prefixo passage e inclui apenas campos permitidos", () => {
    const result = build({
      attributes: {
        storageType: "Temperatura controlada",
        capacity: 200,
        internalNotes: "não indexar",
        contactEmail: "vendas@example.com",
        nested: { secret: true },
      },
    });

    expect(result.text.startsWith("passage: ")).toBe(true);
    expect(result.text).toContain("storageType: Temperatura controlada");
    expect(result.text).toContain("capacity: 200");
    expect(result.text).not.toContain("internalNotes");
    expect(result.text).not.toContain("contactEmail");
    expect(result.text).not.toContain("secret");
    expect(result.text).not.toContain("vendas@example.com");
  });

  it("redige email, telefone, NIF e IBAN antes do embedding", () => {
    const result = build({
      description:
        "Contacto: vendas@example.com, telefone +351 912 345 678, NIF: 123456789, IBAN PT50 0002 0123 1234 5678 9015 4.",
      attributes: {
        storageType: "Frio",
        note: "joao@example.com",
      },
    });

    expect(result.redacted).toBe(true);
    expect(result.text).not.toContain("vendas@example.com");
    expect(result.text).not.toContain("912 345 678");
    expect(result.text).not.toContain("123456789");
    expect(result.text).not.toContain("PT50 0002");
    expect(result.text).toContain("[email]");
    expect(result.text).toContain("[telefone]");
    expect(result.text).toContain("[nif]");
    expect(result.text).toContain("[iban]");
  });

  it("é estável com espaços/casing iguais e muda com o conteúdo", () => {
    const first = build();
    const second = buildEmbeddingText({
      title: "  Armazém   frigorífico ",
      description: "Câmara frigorífica para paletes.",
      categoryName: "Armazenagem",
      attributes: { capacity: 200, storageType: "Temperatura controlada" },
      model,
      modelRevision,
    });
    const changed = build({ title: "Armazém seco" });

    expect(first.contentHash).toBe(second.contentHash);
    expect(first.text).toBe(second.text);
    expect(changed.contentHash).not.toBe(first.contentHash);
  });

  it("muda o hash quando o modelo, revisão ou template mudam", () => {
    const base = build();
    const otherModel = build({ model: "outro-modelo" });
    const otherRevision = build({ modelRevision: "outra-revisao" });

    expect(otherModel.contentHash).not.toBe(base.contentHash);
    expect(otherRevision.contentHash).not.toBe(base.contentHash);
  });

  it("normaliza atributos de forma determinística", () => {
    const a = formatPublicAttributes({
      materials: ["alumínio", "aço"],
      capacity: 10,
      noFrost: true,
    });
    const b = formatPublicAttributes({
      noFrost: true,
      capacity: 10,
      materials: ["alumínio", "aço"],
    });

    expect(a).toBe(b);
    expect(a).toContain("materials: alumínio, aço");
    expect(a).toContain("noFrost: sim");
  });

  it("não deixa PII passar em texto livre sem formato conhecido", () => {
    const redacted = redactPII(
      "Email: a.b+tag@sub.example.pt; tel: 210000000; NIPC 509999999.",
    );

    expect(redacted).not.toContain("a.b+tag@sub.example.pt");
    expect(redacted).not.toContain("210000000");
    expect(redacted).not.toContain("509999999");
  });
});
