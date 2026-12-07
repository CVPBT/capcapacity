import { describe, expect, it } from "vitest";
import {
  assertDealTransition,
  assertIntroductionTransition,
  assertMilestoneTransition,
  canReviewDeal,
  InvalidStateTransitionError,
} from "./state";

describe("máquinas de estado dos deals geridos", () => {
  it("permite as transições válidas da introdução", () => {
    expect(() =>
      assertIntroductionTransition("REQUESTED", "ACCEPTED"),
    ).not.toThrow();
    expect(() =>
      assertIntroductionTransition("REQUESTED", "DECLINED"),
    ).not.toThrow();
    expect(() =>
      assertIntroductionTransition("REQUESTED", "EXPIRED"),
    ).not.toThrow();
  });

  it("rejeita aceitar uma introdução já terminal", () => {
    expect(() => assertIntroductionTransition("ACCEPTED", "ACCEPTED")).toThrow(
      InvalidStateTransitionError,
    );
    expect(() => assertIntroductionTransition("DECLINED", "ACCEPTED")).toThrow(
      InvalidStateTransitionError,
    );
  });

  it("exige que o deal passe por termos aceites antes de estar em curso", () => {
    expect(() =>
      assertDealTransition("TERMS_ACCEPTED", "IN_PROGRESS"),
    ).not.toThrow();
    expect(() => assertDealTransition("DRAFT", "IN_PROGRESS")).toThrow(
      InvalidStateTransitionError,
    );
    expect(() => assertDealTransition("COMPLETED", "IN_PROGRESS")).toThrow(
      InvalidStateTransitionError,
    );
  });

  it("valida a ordem dos milestones", () => {
    expect(() => assertMilestoneTransition("PENDING", "FUNDED")).not.toThrow();
    expect(() =>
      assertMilestoneTransition("FUNDED", "SUBMITTED"),
    ).not.toThrow();
    expect(() =>
      assertMilestoneTransition("SUBMITTED", "ACCEPTED"),
    ).not.toThrow();
    expect(() =>
      assertMilestoneTransition("ACCEPTED", "RELEASED"),
    ).not.toThrow();
    expect(() => assertMilestoneTransition("PENDING", "RELEASED")).toThrow(
      InvalidStateTransitionError,
    );
    expect(() => assertMilestoneTransition("RELEASED", "ACCEPTED")).toThrow(
      InvalidStateTransitionError,
    );
  });

  it("só permite reviews em deals concluídos", () => {
    expect(canReviewDeal("COMPLETED")).toBe(true);
    expect(canReviewDeal("ACCEPTED")).toBe(false);
    expect(canReviewDeal("IN_PROGRESS")).toBe(false);
    expect(canReviewDeal("TERMS_ACCEPTED")).toBe(false);
    expect(canReviewDeal("DRAFT")).toBe(false);
    expect(canReviewDeal("CANCELLED")).toBe(false);
  });
});
