import { cn } from "cn";
import { Link } from "@/i18n/navigation";

type Props = {
  className?: string;
  /** Rodapé e outras superfícies escuras. */
  inverse?: boolean;
};

/**
 * Marca CapCapacity: a abertura em "C" representa capacidade disponível e o
 * quadrado âmbar é a peça que entra nessa abertura — a correspondência.
 */
function Brand({ className, inverse = false }: Props) {
  return (
    <Link
      href="/"
      className={cn(
        "group inline-flex shrink-0 items-center gap-2.5 rounded-sm",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid size-9 place-items-center rounded-md",
          inverse
            ? "bg-footer-foreground text-footer"
            : "bg-foreground text-background",
        )}
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden="true"
          className="size-[1.4rem]"
        >
          <path
            d="M21.75 8.5a9.25 9.25 0 1 0 0 15"
            stroke="currentColor"
            strokeWidth="2.75"
            strokeLinecap="round"
          />
          <rect
            x="20.9"
            y="14.15"
            width="3.7"
            height="3.7"
            rx="0.5"
            fill="currentColor"
            className="text-accent transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
          />
        </svg>
      </span>
      <span
        className={cn(
          "font-display text-[1.5rem] leading-none font-semibold tracking-[0.005em]",
          inverse ? "text-footer-foreground" : "text-foreground",
        )}
      >
        CapCapacity
      </span>
    </Link>
  );
}

export { Brand };
