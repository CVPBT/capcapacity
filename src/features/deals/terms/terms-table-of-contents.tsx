"use client";

import { ChevronDown, List, MoveUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Item = {
  id: string;
  title: string;
};

type Props = {
  items: readonly Item[];
  title: string;
  ariaLabel: string;
  backToTopLabel: string;
};

type TocListProps = {
  items: readonly Item[];
  activeId: string;
  onNavigate?: () => void;
};

/**
 * Sticky in-page navigation for the legal document. The active section is
 * updated from scroll position (rather than IntersectionObserver) so that
 * scrolling up and jumping directly to a fragment both highlight the same
 * heading. On mobile the same list is a native <details> disclosure.
 */
function TermsTableOfContents({
  items,
  title,
  ariaLabel,
  backToTopLabel,
}: Props) {
  const [activeId, setActiveId] = useState(items[0]?.id ?? "");
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const headings = items
      .map((item) => document.getElementById(item.id))
      .filter((element): element is HTMLElement => element !== null);

    if (headings.length === 0) {
      return;
    }

    let frame = 0;

    const update = () => {
      frame = 0;
      const offset = 128;
      let next = headings[0]?.id ?? "";

      for (const heading of headings) {
        if (heading.getBoundingClientRect().top <= offset) {
          next = heading.id;
        }
      }

      setActiveId((current) => (current === next ? current : next));
    };

    const onScroll = () => {
      if (frame !== 0) {
        return;
      }

      frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    return () => {
      if (frame !== 0) {
        window.cancelAnimationFrame(frame);
      }

      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [items]);

  function closeMobileMenu() {
    if (detailsRef.current) {
      detailsRef.current.open = false;
    }
  }

  return (
    <>
      <details
        ref={detailsRef}
        className="group rounded-xl border border-border bg-surface p-4 shadow-xs lg:hidden print:hidden"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-foreground">
          <span className="flex items-center gap-2">
            <List aria-hidden="true" className="size-4 text-primary" />
            {title}
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>

        <nav
          aria-label={ariaLabel}
          className="mt-4 border-t border-border pt-3"
        >
          <TocList
            items={items}
            activeId={activeId}
            onNavigate={closeMobileMenu}
          />
        </nav>
      </details>

      <aside className="hidden lg:block print:hidden">
        <div className="sticky top-28">
          <p className="label-tech">{title}</p>

          <nav aria-label={ariaLabel} className="mt-3">
            <TocList items={items} activeId={activeId} />
          </nav>

          <a
            href="#page-top"
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <MoveUp aria-hidden="true" className="size-3.5" />
            {backToTopLabel}
          </a>
        </div>
      </aside>
    </>
  );
}

function TocList({ items, activeId, onNavigate }: TocListProps) {
  return (
    <ol className="flex flex-col border-l border-border">
      {items.map((item, index) => {
        const isActive = item.id === activeId;

        return (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={isActive ? "location" : undefined}
              onClick={onNavigate}
              className={`-ml-px flex items-start gap-3 border-l-2 py-2 pl-3 text-sm leading-snug transition-colors ${
                isActive
                  ? "border-primary font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:border-border-strong hover:text-foreground"
              }`}
            >
              <span
                aria-hidden="true"
                className="mt-0.5 font-mono text-[0.6875rem] tabular-nums text-muted-foreground/70"
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              <span>{item.title}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );
}

export { TermsTableOfContents };
