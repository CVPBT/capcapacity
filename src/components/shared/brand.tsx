import { cn } from "cn";
import Image from "next/image";
import { Link } from "@/i18n/navigation";

type Props = {
  className?: string;
  /** Destino do wordmark. A consola de administração aponta para `/admin`. */
  href?: string;
  /** Rodapé e outras superfícies escuras. */
  inverse?: boolean;
};

/** Marca CapCapacity, com o símbolo oficial e o wordmark. */
function Brand({ className, href = "/", inverse = false }: Props) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex shrink-0 items-center gap-2.5 rounded-sm transition-opacity hover:opacity-90",
        className,
      )}
    >
      <Image
        src="/brand/logo.png"
        alt=""
        width={36}
        height={36}
        sizes="36px"
        className={cn(
          "size-9 shrink-0 rounded-lg",
          inverse && "ring-1 ring-footer-foreground/25",
        )}
      />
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
