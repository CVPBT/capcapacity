export type MatchReputation = {
  average: number | null;
  count: number;
  published: boolean;
};

export type MatchIntroductionStatus =
  | "REQUESTED"
  | "ACCEPTED"
  | "DECLINED"
  | "EXPIRED"
  | "CANCELLED";

export type MatchIntroduction = {
  id: string;
  status: MatchIntroductionStatus;
  direction: "outgoing" | "incoming";
  dealId: string | null;
};

export type MatchFactor = {
  key: string;
  label: string;
  dataType: string;
  unit: string | null;
  value: number | null;
  offerValue: unknown;
  needValue: unknown;
  status: "match" | "partial" | "mismatch" | "unknown";
  required: boolean;
};

export type ProtectedContact = {
  name: string | null;
  email: string | null;
  phone: string | null;
};

export type MatchItem = {
  introduction?: MatchIntroduction | null;
  id: string;
  offerId: string;
  needId: string;
  ownKind: "offer" | "need";
  own: {
    id: string;
    title: string;
    category: { name: string; slug: string };
  };
  counterpart: {
    kind: "offer" | "need";
    id: string;
    title: string;
    description: string | null;
    category: { name: string; slug: string };
    organization: {
      id: string;
      country: string | null;
      certifications: string[];
      reputation: MatchReputation;
    };
  };
  compatibilityScore: number;
  coverageScore: number;
  confidenceScore: number;
  rankingScore: number;
  semanticScore?: number | null;
  contact: ProtectedContact | null;
  explanation: {
    factors: MatchFactor[];
  };
};
