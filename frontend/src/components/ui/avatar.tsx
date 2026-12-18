import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";
import { cn } from "@/lib/utils";

export function Avatar({ src, name, className }: { src?: string; name: string; className?: string }) {
  return (
    <AvatarPrimitive.Root
      className={cn(
        "hairline flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary font-semibold",
        className,
      )}
      aria-hidden="true"
    >
      {src && <AvatarPrimitive.Image src={src} alt="" className="size-full object-cover" />}
      <AvatarPrimitive.Fallback>{Array.from(name)[0]?.toUpperCase()}</AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}
