import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";

export function Avatar({ src, name }: { src?: string; name: string }) {
  return (
    <AvatarPrimitive.Root
      className="hairline flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-secondary font-semibold"
      aria-hidden="true"
    >
      {src && <AvatarPrimitive.Image src={src} alt="" className="size-full object-cover" />}
      <AvatarPrimitive.Fallback>{Array.from(name)[0]?.toUpperCase()}</AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}
