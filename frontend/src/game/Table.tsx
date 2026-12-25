import type { AppRouter } from "@btl/backend/router";
import type { inferRouterOutputs } from "@trpc/server";
import { useLayoutEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";

export type Snapshot = inferRouterOutputs<AppRouter>["game"]["join"];
type Player = Snapshot["players"][number];
const colors = ["text-bot-sky", "text-bot-peach", "text-bot-lilac", "text-bot-gold", "text-bot-rose"];

export function playerName(state: Snapshot, player: Player) {
  return player.id === state.playerId ? m.you() : player.profile.displayName;
}

function Robot({ index }: { index: number }) {
  return (
    <svg viewBox="0 0 48 48" className={cn("size-full", colors[index % colors.length])} aria-hidden="true">
      <circle cx="24" cy="24" r="24" fill="currentColor" fillOpacity=".15" />
      <path d="M24 11v6M9 24v5m30-5v5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <circle cx="24" cy="10" r="2.5" fill="currentColor" />
      <rect x="11" y="15" width="26" height="22" rx="8" fill="currentColor" />
      <rect x="14" y="19" width="20" height="12" rx="5" fill="var(--background)" />
      {index % 2 === 0 ? (
        <path d="M19 24v2m10-2v2" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      ) : (
        <path d="m17 26 2-2 2 2m6 0 2-2 2 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      )}
    </svg>
  );
}

function Bottle({ state, from, to }: { state: Snapshot; from: number; to: number }) {
  const ref = useRef<SVGSVGElement>(null);
  const [firstSeen] = useState(state.serverTime);
  const { turn } = state;
  const start = turn.phase === "spinning" ? turn.spinStartedAt : 0;
  const end = turn.phase === "spinning" ? turn.spinEndsAt : 0;

  useLayoutEffect(() => {
    const bottle = ref.current;
    if (!bottle || !end || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const spin = bottle.animate([{ transform: `rotate(${from}deg)` }, { transform: `rotate(${to + 1080}deg)` }], {
      duration: end - start,
      delay: start - firstSeen,
      easing: "cubic-bezier(.15,.55,.18,1)",
    });
    return () => spin.cancel();
  }, [start, end, firstSeen, from, to]);

  return (
    <svg
      ref={ref}
      viewBox="0 0 60 160"
      aria-hidden="true"
      className="absolute h-[42%] drop-shadow-bottle"
      style={{ transform: `rotate(${to}deg)` }}
    >
      <defs>
        <linearGradient id="glass">
          <stop stopColor="var(--glass-dark)" />
          <stop offset=".18" stopColor="var(--glass-mid)" />
          <stop offset=".32" stopColor="var(--glass-light)" />
          <stop offset=".48" stopColor="var(--glass-mid)" />
          <stop offset=".9" stopColor="var(--glass-dark)" />
          <stop offset="1" stopColor="var(--glass-mid)" />
        </linearGradient>
      </defs>
      <path
        d="M21 10h18v33c0 20 17 17 17 39v63q0 11-11 11H15Q4 156 4 145V82c0-22 17-19 17-39Z"
        fill="url(#glass)"
        stroke="var(--glass-mid)"
      />
      <path
        d="M12 140V82q0-9 6-14"
        stroke="var(--glass-light)"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        opacity=".8"
      />
      <rect x="18" y="4" width="24" height="11" rx="3" fill="var(--foreground)" />
      <path d="M21 21h18M10 148h40" stroke="var(--glass-dark)" strokeWidth="3" opacity=".7" />
      <path d="M4 86q26 5 52 0v41q-26 5-52 0Z" fill="var(--foreground)" />
      <path d="M30 119c-2-2-13-9-13-16 0-7 9-10 13-3 4-7 13-4 13 3 0 7-11 14-13 16" fill="var(--glass-dark)" />
    </svg>
  );
}

export function Table({ state }: { state: Snapshot }) {
  const { players, turn, playerId } = state;
  const me = players.findIndex((player) => player.id === playerId);
  const angle = (index: number) => 180 + ((index - me) * 360) / players.length;
  const from = angle(players.findIndex((player) => player.id === turn.spinner));
  const to = turn.phase === "waiting" ? from : angle(players.findIndex((player) => player.id === turn.target));
  const compact = players.length > 7;

  return (
    <div className="game-table relative grid aspect-square place-items-center">
      <div className="hairline absolute inset-[11%] rounded-full bg-card shadow-table" />
      <svg viewBox="0 0 200 200" className="absolute size-[68%] text-border" aria-hidden="true">
        <circle cx="100" cy="100" r="96" fill="none" stroke="currentColor" />
        <circle
          cx="100"
          cy="100"
          r="88"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeDasharray="1 9"
          pathLength="600"
        />
      </svg>
      <Bottle key={`${turn.turnId}-${turn.phase}`} state={state} from={from} to={to} />
      {players.map((player, index) => {
        const radians = (angle(index) * Math.PI) / 180;
        const isSpinner = player.id === turn.spinner;
        const isTarget = (turn.phase === "choosing" || turn.phase === "reveal") && player.id === turn.target;
        const name = playerName(state, player);
        return (
          <div
            key={player.id}
            className={cn(
              "absolute flex -translate-x-1/2 -translate-y-1/2 justify-center",
              compact ? "w-[19%]" : "w-[30%]",
            )}
            style={{ left: `${50 + 39 * Math.sin(radians)}%`, top: `${50 - 39 * Math.cos(radians)}%` }}
          >
            <div
              className={cn(
                "rounded-full bg-background ring-offset-2 ring-offset-background",
                compact ? "size-[clamp(1.75rem,13cqw,2.25rem)]" : "size-[clamp(2rem,19cqw,3rem)]",
                isSpinner && "ring-2 ring-foreground",
                isTarget && "ring-2 ring-positive",
              )}
            >
              {player.isBot ? (
                <Robot index={index} />
              ) : (
                <Avatar className="size-full" name={player.profile.displayName} src={player.profile.photoUrl} />
              )}
            </div>
            <span
              className={cn(
                "absolute top-full mt-1.5 max-w-full truncate rounded-full bg-background px-1.5 text-xs font-medium",
                isTarget
                  ? "text-positive"
                  : isSpinner || player.id === playerId
                    ? "text-foreground"
                    : "text-muted-foreground",
              )}
            >
              {name}
            </span>
          </div>
        );
      })}
    </div>
  );
}
