/**
 * Structure of the platform contract page.
 *
 * The copy lives in `messages/{pt,en}.json` under `ManagedDealsTerms`; this
 * module only fixes the order, anchors and shape used by the renderer. Adding
 * a clause means adding its key here and the matching block in both locales.
 */

export type TermsNamedItem = {
  term: string;
  definition: string;
};

export type TermsHighlight = {
  value: string;
  label: string;
  body: string;
};

export type TermsTable = {
  columns: string[];
  rows: string[][];
};

export type TermsSection = {
  /** Full heading shown on the page, including the clause number. */
  title: string;
  /** Compact label used by the table of contents. */
  shortTitle: string;
  intro?: string;
  paragraphs?: string[];
  /** Numbered clause items (1., 2., ...). */
  items?: string[];
  /** Parties introduced before the definitions. */
  parties?: string[];
  definitionsIntro?: string;
  definitions?: TermsNamedItem[];
  highlight?: TermsHighlight;
  table?: TermsTable;
  /** Acceptance declaration text shown in a highlighted box. */
  checkbox?: string;
};

export type TermsRecitals = {
  title: string;
  items: string[];
  closing: string;
};

export type TermsSummary = {
  title: string;
  items: TermsHighlight[];
};

export type ManagedDealsTermsSections = {
  parties: TermsSection;
  object: TermsSection;
  liability: TermsSection;
  commission: TermsSection;
  discount: TermsSection;
  payment: TermsSection;
  breach: TermsSection;
  data: TermsSection;
  duration: TermsSection;
  law: TermsSection;
  acceptance: TermsSection;
};

/**
 * Anchor order for the in-page navigation. The `key` maps to the `sections`
 * object in the message catalog; the `id` is the stable URL fragment.
 */
export const MANAGED_DEALS_TERMS_SECTIONS = [
  { id: "parties", key: "parties" },
  { id: "object", key: "object" },
  { id: "liability", key: "liability" },
  { id: "commission", key: "commission" },
  { id: "discount", key: "discount" },
  { id: "payment", key: "payment" },
  { id: "breach", key: "breach" },
  { id: "data", key: "data" },
  { id: "duration", key: "duration" },
  { id: "law", key: "law" },
  { id: "acceptance", key: "acceptance" },
] as const;
