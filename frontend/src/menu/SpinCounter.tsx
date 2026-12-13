import { Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { m } from "@/paraglide/messages.js";
import { spinLimit, spinStatus } from "./spins";

function SpinDial({ count }: { count: number }) {
  const segment = 360 / spinLimit;
  const gap = 6;
  const arc = segment - gap;
  return (
    <svg viewBox="0 0 240 240" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
      {Array.from({ length: spinLimit }, (_, index) => {
        const angle = index * segment + gap / 2;
        return (
          <circle
            key={angle}
            cx="120"
            cy="120"
            r="115"
            pathLength={360}
            fill="none"
            stroke="currentColor"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={`${arc} ${360 - arc}`}
            transform={`rotate(${angle} 120 120)`}
            className={index < count ? "text-primary" : "text-border"}
          />
        );
      })}
      <circle
        cx="120"
        cy="120"
        r="102"
        fill="none"
        stroke="currentColor"
        className="text-muted-foreground/50"
        pathLength="120"
        strokeDasharray="0.2 1.8"
        strokeWidth="4"
      />
    </svg>
  );
}

export function SpinCounter({ balance, nextSpinAt }: { balance: number; nextSpinAt: number }) {
  const [now, setNow] = useState(Date.now);
  const { count, seconds } = spinStatus(balance, nextSpinAt, now);
  const full = seconds === 0;

  useEffect(() => {
    if (full) return;
    const update = () => setNow(Date.now());
    const interval = window.setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", update);
    };
  }, [full]);

  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative grid aspect-square w-[min(72vw,38svh,18rem)] min-w-44 place-content-center rounded-full text-center shadow-halo">
        <SpinDial count={count} />
        <h1 className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">{m.spins()}</h1>
        <p className="text-counter leading-none font-semibold tracking-tight tabular-nums">{count}</p>
        <span className="text-sm text-muted-foreground">{m.spinLimit({ limit: spinLimit })}</span>
      </div>
      <p className="flex items-center gap-2 text-sm text-muted-foreground tabular-nums">
        {full ? (
          m.full()
        ) : (
          <>
            <Timer size={16} aria-hidden />
            {m.nextSpin({ time })}
          </>
        )}
      </p>
    </div>
  );
}
