import "server-only";
import {
  ArrowRight,
  BadgePercent,
  Building2,
  CalendarClock,
  CheckCircle2,
  FileSignature,
  Info,
  Landmark,
  Link2,
  Percent,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PrintTermsButton } from "@/features/deals/terms/print-terms-button";
import {
  MANAGED_DEALS_TERMS_SECTIONS,
  type ManagedDealsTermsSections,
  type TermsHighlight,
  type TermsNamedItem,
  type TermsRecitals,
  type TermsSection as TermsSectionData,
  type TermsSummary,
  type TermsTable,
} from "@/features/deals/terms/sections";
import { TermsTableOfContents } from "@/features/deals/terms/terms-table-of-contents";
import { Link } from "@/i18n/navigation";

type Props = {
  locale: string;
  version: string;
};

const SECTION_ICONS: Record<string, typeof Scale> = {
  parties: Landmark,
  object: FileSignature,
  liability: Scale,
  commission: Percent,
  discount: BadgePercent,
  payment: CalendarClock,
  breach: Info,
  data: ShieldCheck,
  duration: CalendarClock,
  law: Scale,
  acceptance: CheckCircle2,
};

/**
 * Platform contract page. The legal copy is loaded from the
 * `ManagedDealsTerms` message namespace in both locales; only the structure,
 * anchors and layout live here.
 */
async function ManagedDealsTermsPage({ locale, version }: Props) {
  const t = await getTranslations({
    locale,
    namespace: "ManagedDealsTerms",
  });
  const sections = t.raw("sections") as ManagedDealsTermsSections;
  const recitals = t.raw("recitals") as TermsRecitals;
  const summary = t.raw("summary") as TermsSummary;

  const tocItems = [
    { id: "recitals", title: recitals.title },
    ...MANAGED_DEALS_TERMS_SECTIONS.map((section) => ({
      id: section.id,
      title: sections[section.key].shortTitle,
    })),
  ];

  const anchorLabel = (title: string) => t("page.anchorLabel", { title });

  return (
    <div id="page-top" className="flex flex-col gap-7 sm:gap-8">
      <Card className="gap-0 overflow-hidden rounded-2xl px-5 sm:px-8 print:border-0 print:px-0 print:py-0 print:shadow-none">
        <PageHeader
          eyebrow={t("page.eyebrow")}
          title={t("page.title")}
          description={t("page.description")}
          className="print:border-b-0 print:pb-0"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success">{t("page.currentBadge")}</Badge>
              <Badge variant="outline">
                {t("page.versionLabel")} {version}
              </Badge>
              <PrintTermsButton label={t("page.print")} />
            </div>
          }
        />

        <p className="mt-4 text-xs text-muted-foreground">
          {t("page.updatedLabel")}: {t("page.updatedDate")}
        </p>
      </Card>

      <section
        aria-labelledby="summary-title"
        className="overflow-hidden rounded-xl border border-border bg-surface shadow-xs print:break-inside-avoid"
      >
        <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-3.5">
          <p id="summary-title" className="label-tech text-accent-strong">
            {summary.title}
          </p>
          <Scale aria-hidden="true" className="size-4 text-primary" />
        </div>

        <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
          {summary.items.map((item) => (
            <div key={item.label} className="min-w-0 bg-surface p-4 sm:p-5">
              <p className="font-heading text-3xl leading-none font-semibold tracking-tight tabular-nums">
                {item.value}
              </p>
              <p className="mt-2 text-sm font-semibold text-foreground">
                {item.label}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {item.body}
              </p>
            </div>
          ))}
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
            id="recitals"
            title={recitals.title}
            anchorLabel={anchorLabel(recitals.title)}
          >
            <ol className="flex flex-col gap-2.5">
              {recitals.items.map((item, index) => (
                <li key={item} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-border bg-surface-subtle font-mono text-[0.6875rem] font-semibold text-muted-foreground"
                  >
                    {String.fromCharCode(65 + index)}
                  </span>
                  <span className="max-w-[72ch] text-[0.9375rem] leading-7 text-muted-foreground">
                    {item}
                  </span>
                </li>
              ))}
            </ol>
            <p className="border-t border-border pt-4 text-[0.9375rem] leading-7 font-medium text-foreground/90">
              {recitals.closing}
            </p>
          </TermsSection>

          {MANAGED_DEALS_TERMS_SECTIONS.map((section) => {
            const content = sections[section.key];
            const Icon = SECTION_ICONS[section.key] ?? Scale;

            return (
              <TermsSection
                key={section.id}
                id={section.id}
                title={content.title}
                anchorLabel={anchorLabel(content.title)}
                icon={<Icon aria-hidden="true" className="size-4" />}
              >
                <SectionBody
                  section={content}
                  acceptanceCta={t("page.acceptanceCta")}
                />
              </TermsSection>
            );
          })}
        </div>
      </div>

      <footer className="rounded-xl border border-border bg-surface-subtle/60 p-5 text-xs leading-relaxed text-muted-foreground print:border-0 print:bg-transparent print:p-0">
        <p>{t("footer.versionNote", { version })}</p>
      </footer>
    </div>
  );
}

function SectionBody({
  section,
  acceptanceCta,
}: {
  section: TermsSectionData;
  acceptanceCta: string;
}) {
  return (
    <>
      {section.intro ? <Lead>{section.intro}</Lead> : null}

      {section.parties ? <PartyList items={section.parties} /> : null}

      {section.paragraphs ? <Paragraphs items={section.paragraphs} /> : null}

      {section.items ? <NumberedItems items={section.items} /> : null}

      {section.definitionsIntro ? (
        <Lead>{section.definitionsIntro}</Lead>
      ) : null}

      {section.definitions ? (
        <DefinitionList items={section.definitions} />
      ) : null}

      {section.highlight ? <Highlight highlight={section.highlight} /> : null}

      {section.table ? <DataTable table={section.table} /> : null}

      {section.checkbox ? (
        <AcceptanceBox label={section.checkbox} cta={acceptanceCta} />
      ) : null}
    </>
  );
}

type TermsSectionProps = {
  id: string;
  title: string;
  anchorLabel: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
};

function TermsSection({
  id,
  title,
  anchorLabel,
  icon,
  children,
}: TermsSectionProps) {
  const headingId = `${id}-heading`;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className="scroll-mt-28 rounded-xl border border-border bg-card p-5 shadow-xs sm:p-8 print:border-0 print:border-b print:p-0 print:pb-6 print:shadow-none"
    >
      <div className="flex items-start justify-between gap-4 border-b border-border pb-4 print:break-after-avoid">
        <div className="flex min-w-0 items-start gap-3">
          {icon ? (
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-primary-muted/60 text-primary print:hidden">
              {icon}
            </span>
          ) : null}
          <h2 id={headingId} className="text-h3 text-balance">
            {title}
          </h2>
        </div>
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

function NumberedItems({ items }: { items: string[] }) {
  return (
    <ol className="flex flex-col gap-3">
      {items.map((item, index) => (
        <li key={item} className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-border bg-surface-subtle font-mono text-[0.6875rem] font-semibold text-muted-foreground tabular-nums"
          >
            {index + 1}
          </span>
          <p className="max-w-[72ch] text-[0.9375rem] leading-7 text-muted-foreground">
            {item}
          </p>
        </li>
      ))}
    </ol>
  );
}

function PartyList({ items }: { items: string[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((item, index) => (
        <li
          key={item}
          className="flex items-start gap-3 rounded-lg border border-border bg-surface-subtle/40 p-4"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
            {index === 0 ? (
              <Landmark aria-hidden="true" className="size-4" />
            ) : (
              <Building2 aria-hidden="true" className="size-4" />
            )}
          </span>
          <p className="text-sm leading-relaxed text-foreground/90">{item}</p>
        </li>
      ))}
    </ul>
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

function Highlight({ highlight }: { highlight: TermsHighlight }) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-accent/40 bg-accent-subtle/50 p-5 sm:p-6">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
        <span className="font-heading text-5xl leading-none font-semibold tracking-tight text-foreground">
          {highlight.value}
        </span>
        <span className="pb-1 text-sm font-semibold text-foreground/80">
          {highlight.label}
        </span>
      </div>
      <p className="mt-3 max-w-[62ch] text-sm leading-relaxed text-foreground/75">
        {highlight.body}
      </p>
    </div>
  );
}

function DataTable({ table }: { table: TermsTable }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[42rem] border-collapse text-left text-sm">
        <thead className="bg-surface-subtle/60">
          <tr>
            {table.columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="px-4 py-3 text-[0.6875rem] font-semibold tracking-[0.05em] text-muted-foreground uppercase"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {table.rows.map((row) => (
            <tr key={row.join("|")}>
              {row.map((cell, index) => (
                <td
                  key={`${row[0]}-${index}`}
                  className={
                    index === 0
                      ? "px-4 py-3 font-medium text-foreground"
                      : "px-4 py-3 text-muted-foreground"
                  }
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AcceptanceBox({ label, cta }: { label: string; cta: string }) {
  return (
    <div className="rounded-xl border border-primary/25 bg-primary-muted/35 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
          <FileSignature aria-hidden="true" className="size-4" />
        </span>
        <p className="max-w-[62ch] text-sm leading-relaxed font-medium text-foreground">
          {label}
        </p>
      </div>

      <Link
        href="/company/contract"
        className={buttonVariants({ size: "sm", className: "mt-4" })}
      >
        {cta}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );
}

export { ManagedDealsTermsPage };
