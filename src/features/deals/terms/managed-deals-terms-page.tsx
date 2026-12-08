import "server-only";
import {
  Building2,
  Info,
  Link2,
  Mail,
  Scale,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PrintTermsButton } from "@/features/deals/terms/print-terms-button";
import {
  MANAGED_DEALS_TERMS_SECTIONS,
  type ManagedDealsTermsSections,
  type TermsNamedItem,
  type TermsParameter,
  type TermsStep,
} from "@/features/deals/terms/sections";
import { TermsTableOfContents } from "@/features/deals/terms/terms-table-of-contents";

type Props = {
  locale: string;
  version: string;
};

type DraftNotice = {
  title: string;
  body: string;
};

/**
 * Long-form managed-deals terms. The legal copy is loaded from the
 * `ManagedDealsTerms` message namespace in both locales; only the structure,
 * anchors and layout live here.
 */
async function ManagedDealsTermsPage({ locale, version }: Props) {
  const t = await getTranslations({
    locale,
    namespace: "ManagedDealsTerms",
  });
  const sections = t.raw("sections") as ManagedDealsTermsSections;
  const draft = t.raw("draft") as DraftNotice;

  const tocItems = MANAGED_DEALS_TERMS_SECTIONS.map((section) => ({
    id: section.id,
    title: sections[section.key].title,
  }));

  const anchorLabel = (title: string) => t("page.anchorLabel", { title });

  return (
    <div id="page-top" className="flex flex-col gap-7 sm:gap-8">
      <Card className="gap-0 rounded-2xl px-5 sm:px-8 print:border-0 print:px-0 print:py-0 print:shadow-none">
        <PageHeader
          eyebrow={t("page.eyebrow")}
          title={t("page.title")}
          description={t("page.description")}
          className="print:border-b-0 print:pb-0"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="warning">{t("page.draftBadge")}</Badge>
              <PrintTermsButton label={t("page.print")} />
            </div>
          }
        />

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Badge variant="outline">
            {t("page.versionLabel")} {version}
          </Badge>
          <Badge variant="neutral">
            {t("page.updatedLabel")}: {t("page.updatedDate")}
          </Badge>
        </div>
      </Card>

      <section
        aria-labelledby="draft-notice-title"
        className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-subtle p-5 sm:p-6 print:border print:bg-white"
      >
        <Scale
          aria-hidden="true"
          className="mt-0.5 size-5 shrink-0 text-warning"
        />
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2 id="draft-notice-title" className="text-base font-semibold">
            {draft.title}
          </h2>
          <p className="max-w-[80ch] text-sm leading-relaxed text-foreground/80">
            {draft.body}
          </p>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10">
        <TermsTableOfContents
          items={tocItems}
          title={t("page.tocTitle")}
          ariaLabel={t("page.tocAriaLabel")}
          backToTopLabel={t("footer.backToTop")}
        />

        <div className="flex min-w-0 flex-col gap-5">
          <TermsSection
            id="role"
            title={sections.role.title}
            anchorLabel={anchorLabel(sections.role.title)}
          >
            <Paragraphs items={sections.role.paragraphs} />
            <div className="flex items-start gap-2.5 rounded-lg border-l-2 border-primary bg-primary-muted/40 px-4 py-3">
              <ShieldCheck
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-primary"
              />
              <p className="text-sm font-medium leading-relaxed text-foreground">
                {sections.role.callout}
              </p>
            </div>
          </TermsSection>

          <TermsSection
            id="definitions"
            title={sections.definitions.title}
            anchorLabel={anchorLabel(sections.definitions.title)}
          >
            <Lead>{sections.definitions.intro}</Lead>
            <DefinitionList items={sections.definitions.items} />
          </TermsSection>

          <TermsSection
            id="introductions"
            title={sections.introductions.title}
            anchorLabel={anchorLabel(sections.introductions.title)}
          >
            <Lead>{sections.introductions.intro}</Lead>
            <StepList steps={sections.introductions.steps} />
            <Note>{sections.introductions.note}</Note>
          </TermsSection>

          <TermsSection
            id="responsibilities"
            title={sections.responsibilities.title}
            anchorLabel={anchorLabel(sections.responsibilities.title)}
          >
            <Lead>{sections.responsibilities.intro}</Lead>

            <div className="grid gap-4 md:grid-cols-2">
              <ResponsibilityCard
                title={sections.responsibilities.companiesTitle}
                items={sections.responsibilities.companies}
                icon={<Building2 aria-hidden="true" className="size-4" />}
              />
              <ResponsibilityCard
                title={sections.responsibilities.platformTitle}
                items={sections.responsibilities.platform}
                icon={<Settings2 aria-hidden="true" className="size-4" />}
              />
            </div>

            <Note>{sections.responsibilities.note}</Note>
          </TermsSection>

          <TermsSection
            id="commission"
            title={sections.commission.title}
            anchorLabel={anchorLabel(sections.commission.title)}
          >
            <Paragraphs items={sections.commission.paragraphs} />
            <ParameterTable items={sections.commission.parameters} />

            <div className="rounded-lg border border-border bg-surface-subtle/60 p-4 sm:p-5">
              <h3 className="text-sm font-semibold text-foreground">
                {sections.commission.calculationTitle}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {sections.commission.calculation}
              </p>
            </div>

            <div className="rounded-lg border border-accent/40 bg-accent-subtle/50 p-4 sm:p-5">
              <p className="label-tech">{sections.commission.exampleTitle}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-foreground">
                {sections.commission.example}
              </p>
            </div>

            <Note>{sections.commission.note}</Note>
          </TermsSection>

          <TermsSection
            id="payments"
            title={sections.payments.title}
            anchorLabel={anchorLabel(sections.payments.title)}
          >
            <Lead>{sections.payments.intro}</Lead>
            <StepList steps={sections.payments.steps} />
            <Note>{sections.payments.note}</Note>
          </TermsSection>

          <TermsSection
            id="non-circumvention"
            title={sections.nonCircumvention.title}
            anchorLabel={anchorLabel(sections.nonCircumvention.title)}
          >
            <Paragraphs items={sections.nonCircumvention.paragraphs} />
            <DefinitionList items={sections.nonCircumvention.items} />
            <Note>{sections.nonCircumvention.note}</Note>
          </TermsSection>

          <TermsSection
            id="reviews"
            title={sections.reviews.title}
            anchorLabel={anchorLabel(sections.reviews.title)}
          >
            <Paragraphs items={sections.reviews.paragraphs} />
            <DefinitionList items={sections.reviews.items} />
            <Note>{sections.reviews.note}</Note>
          </TermsSection>

          <TermsSection
            id="disputes"
            title={sections.disputes.title}
            anchorLabel={anchorLabel(sections.disputes.title)}
          >
            <Paragraphs items={sections.disputes.paragraphs} />
            <DefinitionList items={sections.disputes.items} />
            <Note>{sections.disputes.note}</Note>
          </TermsSection>

          <TermsSection
            id="data"
            title={sections.data.title}
            anchorLabel={anchorLabel(sections.data.title)}
          >
            <Paragraphs items={sections.data.paragraphs} />
            <DefinitionList items={sections.data.items} />
            <Note>{sections.data.note}</Note>
          </TermsSection>

          <TermsSection
            id="limitations"
            title={sections.limitations.title}
            anchorLabel={anchorLabel(sections.limitations.title)}
          >
            <Paragraphs items={sections.limitations.paragraphs} />
            <DefinitionList items={sections.limitations.items} />
          </TermsSection>

          <TermsSection
            id="contact"
            title={sections.contact.title}
            anchorLabel={anchorLabel(sections.contact.title)}
          >
            <Lead>{sections.contact.body}</Lead>

            <div className="flex flex-wrap gap-2">
              <ContactLink
                label={sections.contact.supportLabel}
                email={sections.contact.supportEmail}
              />
              <ContactLink
                label={sections.contact.privacyLabel}
                email={sections.contact.privacyEmail}
              />
            </div>
          </TermsSection>
        </div>
      </div>

      <footer className="rounded-xl border border-border bg-surface-subtle/60 p-5 text-xs leading-relaxed text-muted-foreground print:border-0 print:bg-transparent print:p-0">
        <p>{t("footer.versionNote", { version })}</p>
        <p className="mt-2 font-medium text-foreground">
          {t("footer.draftNote")}
        </p>
      </footer>
    </div>
  );
}

type TermsSectionProps = {
  id: string;
  title: string;
  anchorLabel: string;
  children: React.ReactNode;
};

function TermsSection({ id, title, anchorLabel, children }: TermsSectionProps) {
  const headingId = `${id}-heading`;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className="scroll-mt-28 rounded-xl border border-border bg-card p-5 shadow-xs sm:p-8 print:border-0 print:border-b print:p-0 print:pb-6 print:shadow-none"
    >
      <div className="flex items-start justify-between gap-4 border-b border-border pb-4 print:break-after-avoid">
        <h2 id={headingId} className="text-h3 text-balance">
          {title}
        </h2>
        <a
          href={`#${id}`}
          aria-label={anchorLabel}
          className="mt-0.5 rounded-sm p-1 text-muted-foreground/70 transition-colors hover:bg-surface-subtle hover:text-foreground focus-visible:text-foreground print:hidden"
        >
          <Link2 aria-hidden="true" className="size-4" />
        </a>
      </div>

      <div className="flex flex-col gap-4 pt-4">{children}</div>
    </section>
  );
}

function Lead({ children }: { children: React.ReactNode }) {
  return (
    <p className="max-w-[72ch] text-[0.9375rem] leading-7 text-foreground/90">
      {children}
    </p>
  );
}

function Paragraphs({ items }: { items: string[] }) {
  return (
    <div className="flex flex-col gap-3">
      {items.map((paragraph) => (
        <p
          key={paragraph}
          className="max-w-[72ch] text-[0.9375rem] leading-7 text-muted-foreground"
        >
          {paragraph}
        </p>
      ))}
    </div>
  );
}

function DefinitionList({ items }: { items: TermsNamedItem[] }) {
  return (
    <dl className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface-subtle/40">
      {items.map((item) => (
        <div
          key={item.term}
          className="grid gap-1 px-4 py-3.5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-5"
        >
          <dt className="text-sm font-semibold text-foreground">{item.term}</dt>
          <dd className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
            {item.definition}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function StepList({ steps }: { steps: TermsStep[] }) {
  return (
    <ol className="flex flex-col gap-4">
      {steps.map((step, index) => (
        <li key={step.title} className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-7 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary-muted/60 font-mono text-xs font-semibold text-primary"
          >
            {String(index + 1).padStart(2, "0")}
          </span>
          <div className="flex min-w-0 flex-col gap-1 pt-0.5">
            <p className="text-sm font-semibold text-foreground">
              {step.title}
            </p>
            <p className="max-w-[66ch] text-sm leading-relaxed text-muted-foreground">
              {step.body}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function ParameterTable({ items }: { items: TermsParameter[] }) {
  return (
    <dl className="divide-y divide-border overflow-hidden rounded-lg border border-border">
      {items.map((item) => (
        <div
          key={item.label}
          className="grid gap-1 px-4 py-3 sm:grid-cols-[12rem_minmax(0,1fr)] sm:items-baseline sm:gap-5"
        >
          <dt className="text-sm font-medium text-foreground">{item.label}</dt>
          <dd className="text-sm leading-relaxed text-muted-foreground">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function ResponsibilityCard({
  title,
  items,
  icon,
}: {
  title: string;
  items: string[];
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-surface-subtle/50 p-4 sm:p-5">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <span className="text-primary">{icon}</span>
        {title}
      </h3>
      <ul className="mt-3 flex flex-col gap-2.5">
        {items.map((item) => (
          <li
            key={item}
            className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground"
          >
            <span
              aria-hidden="true"
              className="mt-2 size-1 shrink-0 rounded-full bg-primary"
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-md border-l-2 border-primary/50 bg-surface-subtle px-4 py-3">
      <Info
        aria-hidden="true"
        className="mt-0.5 size-3.5 shrink-0 text-primary"
      />
      <p className="max-w-[70ch] text-xs leading-relaxed text-muted-foreground">
        {children}
      </p>
    </div>
  );
}

function ContactLink({ label, email }: { label: string; email: string }) {
  return (
    <a
      href={`mailto:${email}`}
      className="inline-flex items-center gap-2 rounded-md border border-border bg-surface-subtle px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-border-strong hover:bg-surface hover:text-primary"
    >
      <Mail aria-hidden="true" className="size-4 text-primary" />
      <span className="text-muted-foreground">{label}:</span>
      <span>{email}</span>
    </a>
  );
}

export { ManagedDealsTermsPage };
