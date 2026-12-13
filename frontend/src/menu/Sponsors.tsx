import { Gift } from "lucide-react";
import { SheetContent, SheetDescription } from "@/components/ui/sheet";
import { m } from "@/paraglide/messages.js";
import { sponsors } from "./fixtures";

export function Sponsors() {
  return (
    <SheetContent title={m.sponsors()}>
      <SheetDescription className="mb-4 text-sm text-muted-foreground">{m.sponsorDescription()}</SheetDescription>
      <ul className="space-y-2">
        {sponsors.map(({ username, reward }) => (
          <li
            key={username}
            className="flex items-center justify-between gap-2 rounded-lg bg-secondary px-4 py-4 font-medium"
          >
            {username}
            <span className="flex items-center gap-1.5 text-sm tabular-nums">
              <Gift size={16} aria-hidden />+{reward}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted-foreground">{m.sponsorPreview()}</p>
    </SheetContent>
  );
}
