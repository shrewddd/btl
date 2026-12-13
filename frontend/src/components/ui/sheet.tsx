import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { m } from "@/paraglide/messages.js";

export const Sheet = Dialog.Root;
export const SheetTrigger = Dialog.Trigger;
export const SheetDescription = Dialog.Description;

export function SheetContent({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Dialog.Portal>
      <Dialog.Backdrop className="fixed inset-0 bg-overlay backdrop-blur-xs transition-opacity data-starting-style:opacity-0 data-ending-style:opacity-0" />
      <Dialog.Popup className="safe-frame fixed inset-x-0 bottom-0 mx-auto max-h-[calc(100dvh-var(--safe-top))] w-full max-w-app overflow-y-auto rounded-t-xl bg-card text-card-foreground shadow-sheet outline-none transition-transform data-starting-style:translate-y-full data-ending-style:translate-y-full">
        <div className="px-5 pt-4 pb-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <Dialog.Title className="text-xl font-semibold">{title}</Dialog.Title>
            <Dialog.Close render={<Button size="icon" variant="ghost" aria-label={m.close()} />}>
              <X aria-hidden size={21} />
            </Dialog.Close>
          </div>
          {children}
        </div>
      </Dialog.Popup>
    </Dialog.Portal>
  );
}
