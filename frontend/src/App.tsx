import { ChevronRight, Gift, Play, Settings as SettingsIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetTrigger } from "@/components/ui/sheet";
import { initializeTelegram, onTelegramBack, player } from "@/lib/telegram";
import { spins } from "@/menu/fixtures";
import { Settings } from "@/menu/Settings";
import { SpinCounter } from "@/menu/SpinCounter";
import { Sponsors } from "@/menu/Sponsors";
import { m } from "@/paraglide/messages.js";

export function App() {
  const [sheet, setSheet] = useState<"settings" | "sponsors" | null>(null);
  const name = player?.first_name.trim() || m.guest();

  useEffect(initializeTelegram, []);
  useEffect(() => {
    if (sheet) return onTelegramBack(() => setSheet(null));
  }, [sheet]);

  return (
    <main className="safe-frame mx-auto flex min-h-[var(--tg-viewport-stable-height,100dvh)] max-w-app flex-col pt-(--safe-top)">
      <header className="flex items-center gap-3 px-5 pt-4">
        <Avatar name={name} src={player?.photo_url} />
        <span className="flex-1 truncate font-semibold">{name}</span>
        <Sheet open={sheet === "settings"} onOpenChange={(open) => setSheet(open ? "settings" : null)}>
          <SheetTrigger render={<Button variant="secondary" size="icon" aria-label={m.settings()} />}>
            <SettingsIcon size={21} aria-hidden />
          </SheetTrigger>
          <Settings close={() => setSheet(null)} />
        </Sheet>
      </header>

      <section className="flex flex-1 flex-col items-center justify-center gap-8 px-5 py-8">
        <SpinCounter {...spins} />
        <Sheet open={sheet === "sponsors"} onOpenChange={(open) => setSheet(open ? "sponsors" : null)}>
          <SheetTrigger render={<Button variant="secondary" className="rounded-full" />}>
            <Gift size={18} aria-hidden />
            {m.freeSpins()}
            <ChevronRight className="text-muted-foreground" size={16} aria-hidden />
          </SheetTrigger>
          <Sponsors />
        </Sheet>
      </section>

      <footer className="px-5 pb-5">
        <Button size="lg" className="w-full" aria-disabled="true">
          <Play size={19} fill="currentColor" aria-hidden />
          {m.play()}
        </Button>
      </footer>
    </main>
  );
}
