import { useQuery } from "@tanstack/react-query";
import { Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SheetContent, SheetDescription } from "@/components/ui/sheet";
import { openTelegramChannel } from "@/lib/telegram";
import { trpc } from "@/lib/trpc";
import { m } from "@/paraglide/messages.js";

export function Sponsors() {
  return (
    <SheetContent title={m.sponsors()}>
      <SponsorList />
    </SheetContent>
  );
}

function SponsorList() {
  const sponsors = useQuery(trpc.sponsors.list.queryOptions(undefined, { retry: false }));

  if (!sponsors.isSuccess) {
    if (sponsors.isPaused) return <p role="status">{m.sponsorsOffline()}</p>;
    if (sponsors.isPending || sponsors.isFetching) return <p role="status">{m.sponsorsLoading()}</p>;

    return (
      <>
        <p role="alert">{m.sponsorsError()}</p>
        <Button className="mt-4" variant="secondary" onClick={() => sponsors.refetch({ cancelRefetch: false })}>
          {m.retry()}
        </Button>
      </>
    );
  }
  if (!sponsors.data.length) return <p role="status">{m.sponsorsEmpty()}</p>;

  return (
    <>
      <SheetDescription className="mb-4 text-sm text-muted-foreground">{m.sponsorDescription()}</SheetDescription>
      <ul className="space-y-2">
        {sponsors.data.map(({ telegramId, handle, spins }) => (
          <li key={telegramId}>
            <Button variant="secondary" size="row" onClick={() => openTelegramChannel(handle)}>
              <span className="truncate">@{handle}</span>
              <span className="flex items-center gap-1.5 text-sm tabular-nums">
                <Gift size={16} aria-hidden />+{spins}
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
