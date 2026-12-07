import { describe, expect, it } from "vitest";
import {
  CommissionError,
  calculateCommission,
  DEFAULT_COMMISSION_RATE,
  MAX_COMMISSION_AMOUNT,
  MIN_COMMISSION_AMOUNT,
} from "./commission";

function amount(value: ReturnType<typeof calculateCommission>): string {
  return value.amount.toFixed(2);
}

describe("cálculo da comissão", () => {
  it("aplica a taxa por defeito de 5%", () => {
    const result = calculateCommission({ amount: "10000.00" });

    expect(result.rate.toFixed(4)).toBe(DEFAULT_COMMISSION_RATE.toFixed(4));
    expect(amount(result)).toBe("500.00");
  });

  it("aplica o mínimo de 250 EUR", () => {
    const result = calculateCommission({ amount: "1000.00" });

    expect(amount(result)).toBe(MIN_COMMISSION_AMOUNT.toFixed(2));
  });

  it("aplica o máximo de 5000 EUR", () => {
    expect(amount(calculateCommission({ amount: "200000.00" }))).toBe(
      MAX_COMMISSION_AMOUNT.toFixed(2),
    );
  });

  it("arredonda para cêntimos", () => {
    const result = calculateCommission({ amount: "12345.67" });

    expect(amount(result)).toBe("617.28");
  });

  it("usa a taxa recebida como snapshot", () => {
    const result = calculateCommission({ amount: "10000", rate: "0.03" });

    expect(result.rate.toFixed(4)).toBe("0.0300");
    expect(amount(result)).toBe("300.00");
  });

  it("rejeita taxas fora do intervalo 3%–8%", () => {
    expect(() =>
      calculateCommission({ amount: "10000", rate: "0.02" }),
    ).toThrow(CommissionError);
    expect(() =>
      calculateCommission({ amount: "10000", rate: "0.09" }),
    ).toThrow(CommissionError);
  });

  it("rejeita valores não positivos ou inválidos", () => {
    expect(() => calculateCommission({ amount: "0" })).toThrow(CommissionError);
    expect(() => calculateCommission({ amount: "-10" })).toThrow(
      CommissionError,
    );
    expect(() => calculateCommission({ amount: "abc" })).toThrow(
      CommissionError,
    );
  });

  it("nunca cobra mais do que o valor do negócio", () => {
    const result = calculateCommission({ amount: "100.00" });

    expect(amount(result)).toBe("100.00");
  });
});
