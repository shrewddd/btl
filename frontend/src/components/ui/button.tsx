import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-semibold select-none transition focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring active:opacity-75 motion-safe:active:scale-95 disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        secondary: "hairline bg-card text-card-foreground hover:bg-secondary",
        positive: "bg-positive text-primary-foreground hover:bg-positive/90",
        negative: "bg-destructive text-primary-foreground hover:bg-destructive/90",
        ghost: "hover:bg-muted",
      },
      size: {
        default: "min-h-12 px-5 text-sm",
        lg: "min-h-15 gap-2.5 px-6 text-lg",
        icon: "size-11 rounded-full",
        row: "min-h-13 w-full justify-between px-4 font-medium",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export function Button({
  className,
  variant,
  size,
  ...props
}: Omit<ButtonPrimitive.Props, "className"> & VariantProps<typeof buttonVariants> & { className?: string }) {
  return <ButtonPrimitive data-slot="button" className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
