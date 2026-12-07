import { MAX_DEAL_AMOUNT_CENTS, parseMoneyToCents } from "./money";

/** Editable milestone row in the deal-creation dialog. */
export type DealMilestoneDraft = {
  title: string;
  amount: string;
  dueDate: string;
  acceptanceCriteria: string;
};

/** Editable deal header in the deal-creation dialog. */
export type DealDraft = {
  title: string;
  amount: string;
  milestones: DealMilestoneDraft[];
  termsAccepted: boolean;
};

export type DealDraftIssue =
  | "titleRequired"
  | "titleTooShort"
  | "amountRequired"
  | "amountInvalid"
  | "amountPositive"
  | "amountTooLarge"
  | "dueDateInvalid"
  | "milestoneRequired"
  | "milestoneTitleRequired"
  | "milestoneAmountRequired"
  | "milestoneAmountInvalid"
  | "milestoneAmountPositive"
  | "milestoneAmountTooLarge"
  | "totalsMismatch"
  | "termsRequired";

export type MilestoneDraftErrors = {
  title: DealDraftIssue | null;
  amount: DealDraftIssue | null;
  dueDate: DealDraftIssue | null;
};

export type DealDraftErrors = {
  title: DealDraftIssue | null;
  amount: DealDraftIssue | null;
  milestones: MilestoneDraftErrors[];
  total: DealDraftIssue | null;
  terms: DealDraftIssue | null;
};

export type DealDraftValidation = {
  ok: boolean;
  errors: DealDraftErrors;
  amountCents: number | null;
  milestoneCents: Array<number | null>;
  totalCents: number;
  remainingCents: number | null;
};

function validateAmount(
  value: string,
  requiredIssue: DealDraftIssue,
  invalidIssue: DealDraftIssue,
  positiveIssue: DealDraftIssue,
  tooLargeIssue: DealDraftIssue,
): { issue: DealDraftIssue | null; cents: number | null } {
  if (!value.trim()) {
    return { issue: requiredIssue, cents: null };
  }

  const cents = parseMoneyToCents(value);

  if (cents === null) {
    return { issue: invalidIssue, cents: null };
  }

  if (cents <= 0) {
    return { issue: positiveIssue, cents };
  }

  if (cents > MAX_DEAL_AMOUNT_CENTS) {
    return { issue: tooLargeIssue, cents };
  }

  return { issue: null, cents };
}

function isValidDateInput(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/**
 * Client-side mirror of the `deal.create` validations that the user can fix
 * before submitting. It deliberately returns stable keys, never copy, so the
 * caller can translate them with next-intl.
 */
export function validateDealDraft(draft: DealDraft): DealDraftValidation {
  const trimmedTitle = draft.title.trim();
  const title =
    trimmedTitle.length === 0
      ? "titleRequired"
      : trimmedTitle.length < 3
        ? "titleTooShort"
        : null;
  const amount = validateAmount(
    draft.amount,
    "amountRequired",
    "amountInvalid",
    "amountPositive",
    "amountTooLarge",
  );

  const milestoneErrors: MilestoneDraftErrors[] = draft.milestones.map(
    (milestone) => {
      const milestoneAmount = validateAmount(
        milestone.amount,
        "milestoneAmountRequired",
        "milestoneAmountInvalid",
        "milestoneAmountPositive",
        "milestoneAmountTooLarge",
      );

      return {
        title: milestone.title.trim() ? null : "milestoneTitleRequired",
        amount: milestoneAmount.issue,
        dueDate:
          milestone.dueDate.trim() &&
          !isValidDateInput(milestone.dueDate.trim())
            ? "dueDateInvalid"
            : null,
      };
    },
  );

  const milestoneCents = draft.milestones.map((milestone) =>
    milestone.amount.trim() ? parseMoneyToCents(milestone.amount) : null,
  );
  const totalCents = milestoneCents.reduce<number>(
    (total, cents) => total + (cents ?? 0),
    0,
  );
  const remainingCents =
    amount.cents === null ? null : amount.cents - totalCents;
  const amountsAreValid =
    amount.issue === null &&
    milestoneCents.every(
      (cents, index) =>
        cents !== null && milestoneErrors[index].amount === null,
    );
  const hasMilestones = draft.milestones.length > 0;
  const total =
    hasMilestones && amountsAreValid && totalCents !== amount.cents
      ? "totalsMismatch"
      : hasMilestones
        ? null
        : "milestoneRequired";
  const terms: DealDraftIssue | null = draft.termsAccepted
    ? null
    : "termsRequired";

  const ok =
    title === null &&
    amount.issue === null &&
    hasMilestones &&
    total === null &&
    terms === null &&
    milestoneErrors.every(
      (milestone) =>
        milestone.title === null &&
        milestone.amount === null &&
        milestone.dueDate === null,
    );

  return {
    ok,
    errors: {
      title,
      amount: amount.issue,
      milestones: milestoneErrors,
      total,
      terms,
    },
    amountCents: amount.cents,
    milestoneCents,
    totalCents,
    remainingCents,
  };
}
