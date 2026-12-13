import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SheetContent } from "@/components/ui/sheet";
import { preference, selectLanguage } from "@/lib/language";
import { m } from "@/paraglide/messages.js";

export function Settings({ close }: { close: () => void }) {
  return (
    <SheetContent title={m.settings()}>
      <h2 className="mb-2 text-sm text-muted-foreground">{m.language()}</h2>
      {([undefined, "uk", "en", "ru"] as const).map((locale) => (
        <Button
          key={locale ?? "auto"}
          variant={preference === locale ? "secondary" : "ghost"}
          size="row"
          aria-pressed={preference === locale}
          onClick={() => {
            selectLanguage(locale);
            close();
          }}
        >
          <span lang={locale}>{locale ? m.languageName({}, { locale }) : m.automatic()}</span>
          {preference === locale && <Check size={18} aria-hidden />}
        </Button>
      ))}
    </SheetContent>
  );
}
