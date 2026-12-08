/**
 * Structure of the managed-deals terms page.
 *
 * The copy lives in `messages/{pt,en}.json` under `ManagedDealsTerms`; this
 * module only fixes the order, anchors and shape used by the renderer. Adding a
 * section means adding its key here and the matching block in both locales.
 */

export type TermsNamedItem = {
  term: string;
  definition: string;
};

export type TermsStep = {
  title: string;
  body: string;
};

export type TermsParameter = {
  label: string;
  value: string;
};

export type ManagedDealsTermsSections = {
  role: {
    title: string;
    paragraphs: string[];
    callout: string;
  };
  definitions: {
    title: string;
    intro: string;
    items: TermsNamedItem[];
  };
  introductions: {
    title: string;
    intro: string;
    steps: TermsStep[];
    note: string;
  };
  responsibilities: {
    title: string;
    intro: string;
    companiesTitle: string;
    companies: string[];
    platformTitle: string;
    platform: string[];
    note: string;
  };
  commission: {
    title: string;
    paragraphs: string[];
    parameters: TermsParameter[];
    calculationTitle: string;
    calculation: string;
    exampleTitle: string;
    example: string;
    note: string;
  };
  payments: {
    title: string;
    intro: string;
    steps: TermsStep[];
    note: string;
  };
  nonCircumvention: {
    title: string;
    paragraphs: string[];
    items: TermsNamedItem[];
    note: string;
  };
  reviews: {
    title: string;
    paragraphs: string[];
    items: TermsNamedItem[];
    note: string;
  };
  disputes: {
    title: string;
    paragraphs: string[];
    items: TermsNamedItem[];
    note: string;
  };
  data: {
    title: string;
    paragraphs: string[];
    items: TermsNamedItem[];
    note: string;
  };
  limitations: {
    title: string;
    paragraphs: string[];
    items: TermsNamedItem[];
  };
  contact: {
    title: string;
    body: string;
    supportLabel: string;
    supportEmail: string;
    privacyLabel: string;
    privacyEmail: string;
  };
};

/**
 * Anchor order for the in-page navigation. The `key` maps to the `sections`
 * object in the message catalog; the `id` is the stable URL fragment.
 */
export const MANAGED_DEALS_TERMS_SECTIONS = [
  { id: "role", key: "role" },
  { id: "definitions", key: "definitions" },
  { id: "introductions", key: "introductions" },
  { id: "responsibilities", key: "responsibilities" },
  { id: "commission", key: "commission" },
  { id: "payments", key: "payments" },
  { id: "non-circumvention", key: "nonCircumvention" },
  { id: "reviews", key: "reviews" },
  { id: "disputes", key: "disputes" },
  { id: "data", key: "data" },
  { id: "limitations", key: "limitations" },
  { id: "contact", key: "contact" },
] as const;
