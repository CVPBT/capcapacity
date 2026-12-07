import { Prisma } from "@/generated/prisma/client";

// Modelo de comissão da Fase 1 (docs/22-modelo-comissao.md, §5.2).
//
// A taxa é guardada como snapshot no Deal no momento da criação. Os limites
// são aplicados sobre o valor do negócio, em EUR, para tornar o modelo
// previsível no piloto.

export const DEFAULT_COMMISSION_RATE = new Prisma.Decimal("0.05");
export const MIN_COMMISSION_RATE = new Prisma.Decimal("0.03");
export const MAX_COMMISSION_RATE = new Prisma.Decimal("0.08");
export const MIN_COMMISSION_AMOUNT = new Prisma.Decimal("250.00");
export const MAX_COMMISSION_AMOUNT = new Prisma.Decimal("5000.00");
export const COMMISSION_CURRENCY = "EUR";

export type DecimalInput = Prisma.Decimal | string | number;

export type CommissionBreakdown = {
  /** Taxa efetivamente aplicada (snapshot), com 4 casas decimais. */
  rate: Prisma.Decimal;
  /** Comissão final, com 2 casas decimais. */
  amount: Prisma.Decimal;
};

export class CommissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CommissionError";
  }
}

function toDecimal(value: DecimalInput, label: string): Prisma.Decimal {
  try {
    const decimal = new Prisma.Decimal(value);

    if (!decimal.isFinite()) {
      throw new Error("not finite");
    }

    return decimal;
  } catch {
    throw new CommissionError(`${label} inválido.`);
  }
}

export function normalizeCommissionRate(
  rate: DecimalInput = DEFAULT_COMMISSION_RATE,
): Prisma.Decimal {
  const decimal = toDecimal(rate, "Taxa de comissão");

  if (
    decimal.lessThan(MIN_COMMISSION_RATE) ||
    decimal.greaterThan(MAX_COMMISSION_RATE)
  ) {
    throw new CommissionError(
      `A taxa de comissão tem de estar entre ${MIN_COMMISSION_RATE.times(100).toString()}% e ${MAX_COMMISSION_RATE.times(100).toString()}%.`,
    );
  }

  return decimal.toDecimalPlaces(4, Prisma.Decimal.ROUND_HALF_UP);
}

// Calcula a comissão sobre o valor efetivamente pago.
//
// - taxa entre 3% e 8% (default 5%);
// - mínimo de 250 EUR e máximo de 5000 EUR;
// - a comissão nunca ultrapassa o próprio valor do negócio.
export function calculateCommission(args: {
  amount: DecimalInput;
  rate?: DecimalInput;
}): CommissionBreakdown {
  const amount = toDecimal(args.amount, "Valor do negócio");

  if (!amount.isFinite() || amount.isZero() || amount.isNegative()) {
    throw new CommissionError("O valor do negócio tem de ser positivo.");
  }

  const rate = normalizeCommissionRate(args.rate);
  const raw = amount.mul(rate).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  const ceiling = Prisma.Decimal.min(MAX_COMMISSION_AMOUNT, amount);
  const floor = Prisma.Decimal.min(MIN_COMMISSION_AMOUNT, ceiling);
  const amountWithGuardrails = Prisma.Decimal.min(
    Prisma.Decimal.max(raw, floor),
    ceiling,
  ).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

  return { rate, amount: amountWithGuardrails };
}
