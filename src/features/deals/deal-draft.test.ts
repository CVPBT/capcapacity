import { describe, expect, it } from "vitest";
import { type DealDraft, validateDealDraft } from "./deal-draft";

function draft(overrides: Partial<DealDraft> = {}): DealDraft {
  return {
    title: "Fornecimento de capacidade",
    amount: "1000",
    milestones: [
      {
        title: "Entrega inicial",
        amount: "600",
        dueDate: "2026-12-31",
        acceptanceCriteria: "Capacidade documentada.",
      },
      {
        title: "Entrega final",
        amount: "400",
        dueDate: "",
        acceptanceCriteria: "",
      },
    ],
    termsAccepted: true,
    ...overrides,
  };
}

describe("validateDealDraft", () => {
  it("accepts a balanced draft", () => {
    const result = validateDealDraft(draft());

    expect(result.ok).toBe(true);
    expect(result.amountCents).toBe(100_000);
    expect(result.milestoneCents).toEqual([60_000, 40_000]);
    expect(result.totalCents).toBe(100_000);
    expect(result.remainingCents).toBe(0);
    expect(result.errors.total).toBeNull();
  });

  it("requires the milestone total to match the deal amount", () => {
    const result = validateDealDraft(draft({ amount: "1200" }));

    expect(result.ok).toBe(false);
    expect(result.errors.total).toBe("totalsMismatch");
    expect(result.remainingCents).toBe(20_000);
  });

  it("requires explicit terms acceptance", () => {
    const result = validateDealDraft(draft({ termsAccepted: false }));

    expect(result.ok).toBe(false);
    expect(result.errors.terms).toBe("termsRequired");
  });

  it("validates title, amount and milestone fields", () => {
    const result = validateDealDraft(
      draft({
        title: "A",
        amount: "0",
        milestones: [
          {
            title: "",
            amount: "",
            dueDate: "2026-02-30",
            acceptanceCriteria: "",
          },
        ],
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.errors.title).toBe("titleTooShort");
    expect(result.errors.amount).toBe("amountPositive");
    expect(result.errors.milestones[0].title).toBe("milestoneTitleRequired");
    expect(result.errors.milestones[0].amount).toBe("milestoneAmountRequired");
    expect(result.errors.milestones[0].dueDate).toBe("dueDateInvalid");
  });

  it("rejects amounts with more than two decimals", () => {
    const result = validateDealDraft(draft({ amount: "10.999" }));

    expect(result.ok).toBe(false);
    expect(result.errors.amount).toBe("amountInvalid");
  });

  it("requires at least one milestone", () => {
    const result = validateDealDraft(draft({ milestones: [] }));

    expect(result.ok).toBe(false);
    expect(result.errors.total).toBe("milestoneRequired");
    expect(result.errors.milestones).toEqual([]);
  });
});
