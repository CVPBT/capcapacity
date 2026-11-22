export type LegalSection = {
  id: string;
  body?: boolean;
  items?: boolean;
};

export const privacySections: LegalSection[] = [
  { id: "controller" },
  { id: "data", items: true },
  { id: "purposes" },
  { id: "public" },
  { id: "retention", items: true },
  { id: "sharing" },
  { id: "cookies" },
  { id: "security" },
  { id: "rights", items: true },
  { id: "changes" },
];

export const termsSections: LegalSection[] = [
  { id: "object" },
  { id: "account" },
  { id: "content" },
  { id: "contacts" },
  { id: "acceptable", items: true },
  { id: "moderation" },
  { id: "ip" },
  { id: "liability" },
  { id: "changes" },
  { id: "law" },
];
