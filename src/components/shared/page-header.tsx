import { cn } from "cn";

type Props = {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
  /** h2 em páginas que já têm um h1 no layout (ex.: área da empresa). */
  titleAs?: "h1" | "h2";
};

/**
 * Cabeçalho editorial comum às páginas de produto. A hierarquia é sempre
 * eyebrow → título → descrição → ação, com uma única linha divisória.
 */
function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
  titleAs = "h1",
}: Props) {
  const Heading = titleAs;

  return (
    <header
      className={cn(
        "flex flex-wrap items-end justify-between gap-x-8 gap-y-4 border-b border-border pb-5",
        className,
      )}
    >
      <div className="flex min-w-0 max-w-[70ch] flex-col gap-1">
        {eyebrow ? (
          <p className="label-tech text-accent-strong">{eyebrow}</p>
        ) : null}
        <Heading
          className={
            titleAs === "h1" ? "text-h1 text-balance" : "text-h2 text-balance"
          }
        >
          {title}
        </Heading>
        {description ? (
          <p className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>

      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

export { PageHeader };
