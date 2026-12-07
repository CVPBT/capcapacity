import { describe, expect, it } from "vitest";
import { parseDealEventPayload } from "./events";

const validCreatedPayload = {
  amount: "1000.00",
  currency: "EUR",
  commissionRate: "0.0500",
  commissionAmount: "250.00",
  milestoneCount: 1,
  creatorParty: "buyer",
  creatorTermsAcceptedAt: "2026-12-07T10:00:00.000Z",
  termsVersion: "2026-12-07",
};

describe("payloads dos eventos de deal", () => {
  it("aceita apenas o schema fechado do evento", () => {
    expect(parseDealEventPayload("DEAL_CREATED", validCreatedPayload)).toEqual(
      validCreatedPayload,
    );
    expect(parseDealEventPayload("DEAL_CREATED", undefined)).toBeUndefined();
  });

  it("rejeita contacto, mensagem ou comentário", () => {
    for (const forbidden of [
      { contact: { email: "a@example.com" } },
      { message: "o meu email é a@example.com" },
      { comment: "telefone 910000000" },
    ]) {
      expect(() =>
        parseDealEventPayload("DEAL_CREATED", {
          ...validCreatedPayload,
          ...forbidden,
        }),
      ).toThrow(/Payload inválido/);
    }
  });

  it("rejeita objetos/arrays aninhados", () => {
    expect(() =>
      parseDealEventPayload("DEAL_CREATED", {
        ...validCreatedPayload,
        amount: { value: "1000.00" },
      }),
    ).toThrow(/Payload inválido/);

    expect(() =>
      parseDealEventPayload("MILESTONE_STATUS_CHANGED", {
        milestoneId: "m1",
        action: "submit",
        from: "PENDING",
        to: "SUBMITTED",
        dealStatus: "IN_PROGRESS",
        extra: ["a@example.com"],
      }),
    ).toThrow(/Payload inválido/);
  });

  it("exige todos os campos do evento", () => {
    expect(() =>
      parseDealEventPayload("DEAL_CREATED", { amount: "1000.00" }),
    ).toThrow(/Payload inválido/);
  });
});
