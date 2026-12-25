import { Input as InputPrimitive } from "@base-ui/react/input";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <InputPrimitive
      data-slot="input"
      // Smaller text makes iOS zoom in on focus.
      className={cn(
        "hairline min-h-11 w-full min-w-0 rounded-full border-input bg-secondary px-4 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}
