"use client";

import { Scale } from "lucide-react";
import { useTranslations } from "next-intl";
import type { LegalSection } from "@/features/legal/sections";
import { Link } from "@/i18n/navigation";

function Paragraphs({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-3">
      {text
        .split(/\n{2,}/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean)
        .map((paragraph) => (
          <p
            key={paragraph}
            className="text-sm leading-relaxed text-muted-foreground"
          >
            {paragraph}
          </p>
        ))}
    </div>
  );
}

function LegalDocument({
  namespace,
  sections,
}: {
  namespace: string;
  sections: LegalSection[];
}) {
  const t = useTranslations(namespace);

  return (
    <article className="mx-auto flex w-full max-w-[78rem] flex-col px-5 py-12 sm:px-8 sm:py-16">
      <header className="flex max-w-[70ch] flex-col gap-3 border-b border-border pb-8">
        <p className="label-tech flex items-center gap-2">
          <Scale aria-hidden="true" className="size-4" strokeWidth={1.75} />
          {t("eyebrow")}
        </p>
        <h1 className="text-h2">{t("title")}</h1>
        <p className="text-xs text-muted-foreground">{t("updated")}</p>
        <p className="text-base leading-relaxed text-muted-foreground">
          {t("intro")}
        </p>
      </header>

      <div className="mt-10 flex max-w-[75ch] flex-col gap-9">
        {sections.map((section) => {
          const base = `sections.${section.id}`;
          const items = section.items
            ? (t.raw(`${base}.items`) as string[] | undefined)
            : undefined;

          return (
            <section key={section.id} className="flex flex-col gap-3">
              <h2 className="text-h3">{t(`${base}.title`)}</h2>
              {section.body !== false ? (
                <Paragraphs text={t(`${base}.body`)} />
              ) : null}
              {items && items.length > 0 ? (
                <ul className="flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed text-muted-foreground">
                  {items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          );
        })}
      </div>

      <footer className="mt-12 max-w-[75ch] rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="font-heading text-base font-semibold">
          {t("contactTitle")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t("contactBody")}
        </p>
        <Link
          href="/help"
          className="mt-4 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("helpCta")}
        </Link>
      </footer>
    </article>
  );
}

export { LegalDocument };
