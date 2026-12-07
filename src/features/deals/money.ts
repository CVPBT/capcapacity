import { formatMoney } from "./format";

/**
 * Money helpers for the deal-creation form.
 *
 * Values are parsed into integer cents so that the milestone total can be
 * compared with the deal amount without floating-point drift. The server
 * remains authoritative; these helpers only block avoidable round trips.
 */

/** Matches the server guardrail for `Deal.amount` (999,999,999,999.99). */
export const MAX_DEAL_AMOUNT_CENTS = 99_999_999_999_999;

const AMOUNT_PATTERN = /^\d+(?:\.\d{1,2})?$/;

/**
 * Parses user input (`"1.234,56"` is not accepted, `"1234,56"` is) into
 * integer cents. Returns `null` for empty, negative, malformed or
 * over-precise values.
 */
export function parseMoneyToCents(value: string): number | null {
  const normalized = value.trim().replace(/\s+/g, "").replace(",", ".");

  if (!AMOUNT_PATTERN.test(normalized)) {
    return null;
  }

  const [euros, decimals = ""] = normalized.split(".");
  const cents = Number(euros) * 100 + Number(decimals.padEnd(2, "0"));

  return Number.isSafeInteger(cents) ? cents : null;
}

/** Converts integer cents back to a decimal amount safe for display. */
export function centsToAmount(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

/** Serialises integer cents for the API (`"1234.56"`). */
export function centsToString(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function formatCents(
  cents: number,
  currency: string,
  locale: string,
): string {
  return formatMoney(centsToAmount(cents), currency, locale);
}

export function sumCents(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
