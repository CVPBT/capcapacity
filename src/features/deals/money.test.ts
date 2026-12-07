import { describe, expect, it } from "vitest";
import {
  centsToAmount,
  centsToString,
  MAX_DEAL_AMOUNT_CENTS,
  parseMoneyToCents,
  sumCents,
} from "./money";

describe("parseMoneyToCents", () => {
  it("parses decimal and comma amounts into cents", () => {
    expect(parseMoneyToCents("1234.56")).toBe(123_456);
    expect(parseMoneyToCents("1234,56")).toBe(123_456);
    expect(parseMoneyToCents("1234.5")).toBe(123_450);
    expect(parseMoneyToCents(" 250 ")).toBe(25_000);
    expect(parseMoneyToCents("0")).toBe(0);
  });

  it("rejects empty, negative, malformed and over-precise values", () => {
    expect(parseMoneyToCents("")).toBeNull();
    expect(parseMoneyToCents("   ")).toBeNull();
    expect(parseMoneyToCents("-10")).toBeNull();
    expect(parseMoneyToCents("10.999")).toBeNull();
    expect(parseMoneyToCents("1.234.56")).toBeNull();
    expect(parseMoneyToCents("10,000.00")).toBeNull();
    expect(parseMoneyToCents("abc")).toBeNull();
    expect(parseMoneyToCents("1e3")).toBeNull();
  });

  it("round-trips cents for the API and display", () => {
    expect(centsToString(123_456)).toBe("1234.56");
    expect(centsToString(100)).toBe("1.00");
    expect(centsToAmount(123_456)).toBe(1234.56);
    expect(sumCents([100, 250, 1])).toBe(351);
  });

  it("rejects values above the server maximum", () => {
    expect(parseMoneyToCents("999999999999.99")).toBe(MAX_DEAL_AMOUNT_CENTS);
    expect(parseMoneyToCents("1000000000000")).toBeGreaterThan(
      MAX_DEAL_AMOUNT_CENTS,
    );
  });
});
