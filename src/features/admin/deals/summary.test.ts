import { describe, expect, it } from "vitest";
import {
  canMarkPayment,
  nextPaymentAction,
  summarizeMilestones,
} from "./summary";

describe("summarizeMilestones", () => {
  it("reports awaiting payment when nothing was received", () => {
    const summary = summarizeMilestones({ pending: 2, disputed: 1 });

    expect(summary.total).toBe(3);
    expect(summary.paymentStatus).toBe("awaiting_funding");
  });

  it("reports partial and full funding", () => {
    expect(summarizeMilestones({ pending: 1, funded: 1 }).paymentStatus).toBe(
      "partially_funded",
    );
    expect(
      summarizeMilestones({ funded: 1, submitted: 1, accepted: 1 })
        .paymentStatus,
    ).toBe("fully_funded");
  });

  it("reports released only when every milestone is released", () => {
    expect(
      summarizeMilestones({ released: 2, accepted: 0 }).paymentStatus,
    ).toBe("released");
    expect(
      summarizeMilestones({ released: 1, accepted: 1 }).paymentStatus,
    ).toBe("fully_funded");
  });
});

describe("manual admin payments", () => {
  it("only exposes the server-supported transitions", () => {
    expect(nextPaymentAction("pending")).toBe("received");
    expect(nextPaymentAction("accepted")).toBe("released");
    expect(nextPaymentAction("funded")).toBeNull();
    expect(nextPaymentAction("submitted")).toBeNull();
    expect(nextPaymentAction("released")).toBeNull();
    expect(nextPaymentAction("disputed")).toBeNull();
  });

  it("mirrors the deal-state guards", () => {
    expect(canMarkPayment("terms_accepted", "received")).toBe(true);
    expect(canMarkPayment("in_progress", "released")).toBe(true);
    expect(canMarkPayment("draft", "received")).toBe(false);
    expect(canMarkPayment("cancelled", "released")).toBe(false);
    expect(canMarkPayment("disputed", "received")).toBe(false);
    expect(canMarkPayment("disputed", "released")).toBe(true);
  });
});
