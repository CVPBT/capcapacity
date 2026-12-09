import type {
  DealStatus,
  IntroductionStatus,
  MilestoneStatus,
} from "@/generated/prisma/client";

// Máquinas de estado do fluxo de deals geridos. As transições são validadas
// no servidor antes de qualquer escrita; os routers não aceitam `status`
// arbitrário do cliente.

const INTRODUCTION_TRANSITIONS: Record<
  IntroductionStatus,
  IntroductionStatus[]
> = {
  REQUESTED: ["ACCEPTED", "DECLINED", "EXPIRED"],
  ACCEPTED: ["CANCELLED"],
  DECLINED: [],
  EXPIRED: [],
  CANCELLED: [],
};

const DEAL_TRANSITIONS: Record<DealStatus, DealStatus[]> = {
  DRAFT: ["TERMS_ACCEPTED", "CANCELLED"],
  TERMS_ACCEPTED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["DELIVERED", "ACCEPTED", "COMPLETED", "DISPUTED", "CANCELLED"],
  DELIVERED: ["ACCEPTED", "COMPLETED", "DISPUTED", "CANCELLED"],
  ACCEPTED: ["COMPLETED", "DISPUTED"],
  COMPLETED: [],
  CANCELLED: [],
  DISPUTED: ["IN_PROGRESS", "COMPLETED", "CANCELLED"],
};

const MILESTONE_TRANSITIONS: Record<MilestoneStatus, MilestoneStatus[]> = {
  PENDING: ["FUNDED", "DISPUTED"],
  FUNDED: ["SUBMITTED", "DISPUTED"],
  SUBMITTED: ["ACCEPTED", "DISPUTED"],
  ACCEPTED: ["RELEASED", "DISPUTED"],
  RELEASED: [],
  DISPUTED: ["PENDING", "FUNDED", "SUBMITTED", "ACCEPTED"],
};

export class InvalidStateTransitionError extends Error {
  constructor(
    readonly entity: "introduction" | "deal" | "milestone",
    readonly from: string,
    readonly to: string,
  ) {
    super(`Transição inválida de ${entity}: ${from} -> ${to}.`);
    this.name = "InvalidStateTransitionError";
  }
}

export function canTransitionIntroduction(
  from: IntroductionStatus,
  to: IntroductionStatus,
): boolean {
  return INTRODUCTION_TRANSITIONS[from].includes(to);
}

export function canTransitionDeal(from: DealStatus, to: DealStatus): boolean {
  return DEAL_TRANSITIONS[from].includes(to);
}

export function canTransitionMilestone(
  from: MilestoneStatus,
  to: MilestoneStatus,
): boolean {
  return MILESTONE_TRANSITIONS[from].includes(to);
}

export function assertIntroductionTransition(
  from: IntroductionStatus,
  to: IntroductionStatus,
): void {
  if (!canTransitionIntroduction(from, to)) {
    throw new InvalidStateTransitionError("introduction", from, to);
  }
}

export function assertDealTransition(from: DealStatus, to: DealStatus): void {
  if (!canTransitionDeal(from, to)) {
    throw new InvalidStateTransitionError("deal", from, to);
  }
}

export function assertMilestoneTransition(
  from: MilestoneStatus,
  to: MilestoneStatus,
): void {
  if (!canTransitionMilestone(from, to)) {
    throw new InvalidStateTransitionError("milestone", from, to);
  }
}

export function canReviewDeal(status: DealStatus): boolean {
  return status === "COMPLETED";
}
