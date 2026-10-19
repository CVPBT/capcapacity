import { Link } from "@/i18n/navigation";

function Brand() {
  return (
    <Link
      href="/"
      className="group inline-flex shrink-0 items-center gap-2.5 rounded-sm focus-visible:outline-none"
    >
      <span
        aria-hidden="true"
        className="relative grid size-8 place-items-center rounded-sm border border-primary bg-primary text-primary-foreground"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="square"
          aria-hidden="true"
          className="size-4"
        >
          <path d="M9 5H5v14h4" />
          <path d="M15 5h4v14h-4" />
        </svg>
        <span className="absolute -top-1 -right-1 size-2 border border-surface bg-accent" />
      </span>
      <span className="font-heading text-[0.9375rem] font-semibold tracking-[-0.025em] text-foreground">
        CapCapacity
      </span>
    </Link>
  );
}

export { Brand };
