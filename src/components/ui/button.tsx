import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const buttonVariantsBase = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] outline-none select-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/35 active:translate-y-px disabled:pointer-events-none disabled:opacity-45 aria-invalid:border-danger aria-invalid:ring-[3px] aria-invalid:ring-danger/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-primary bg-primary text-primary-foreground hover:border-primary-hover hover:bg-primary-hover",
        accent:
          "border-accent bg-accent text-accent-foreground hover:bg-accent/90",
        outline:
          "border-border-strong bg-surface text-foreground hover:border-primary/35 hover:bg-surface-subtle",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-border/70 aria-expanded:bg-secondary",
        ghost:
          "text-foreground hover:bg-surface-subtle hover:text-foreground aria-expanded:bg-surface-subtle",
        destructive:
          "border-danger bg-danger text-primary-foreground hover:bg-danger/90",
        link: "border-transparent bg-transparent text-primary underline underline-offset-4 hover:text-primary-hover",
      },
      size: {
        default: "h-10 px-4",
        xs: "h-7 rounded-sm px-2 text-xs",
        sm: "h-8 rounded-sm px-3 text-[0.8125rem]",
        lg: "h-11 px-5 text-[0.9375rem]",
        icon: "size-10",
        "icon-xs": "size-7 rounded-sm",
        "icon-sm": "size-8 rounded-sm",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

// `cn` faz merge das classes: usar `buttonVariants` diretamente num `<Link>`
// mantinha `border-transparent` e anulava a borda das variantes `outline`.
type ButtonVariantOptions = Parameters<typeof buttonVariantsBase>[0];

function buttonVariants(options?: ButtonVariantOptions) {
  return cn(buttonVariantsBase(options));
}

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
