import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Clock3, Heart, LogOut, RotateCw, Timer, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { onTelegramBack } from "@/lib/telegram";
import { queryClient, trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { trackViewport } from "@/lib/viewport";
import { m } from "@/paraglide/messages.js";
import { Chat, type ChatMode } from "./Chat";
import { playerName, type Snapshot, Table } from "./Table";

export type ExitReason = "expired" | "unauthorized";
type Result = Extract<Snapshot["turn"], { phase: "reveal" }>["result"];

const pollingIntervalMs = 500;

function Outcome({ name, value }: { name: string; value: Result["spinnerOutcome"] }) {
  const Icon = value === "accept" ? Heart : value === "reject" ? X : Clock3;
  const label = value === "accept" ? m.accept() : value === "reject" ? m.reject() : m.timeout();
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
      <span className="max-w-full truncate text-sm font-semibold">{name}</span>
      <span className="flex items-center gap-1 font-medium text-foreground">
        <Icon
          aria-hidden
          size={20}
          className={
            value === "accept"
              ? "fill-positive text-positive"
              : value === "reject"
                ? "text-destructive"
                : "text-muted-foreground"
          }
        />
        {label}
      </span>
    </div>
  );
}

export function Game({ initial, onExit }: { initial: Snapshot; onExit: (reason?: ExitReason) => void }) {
  const [chatMode, setChatMode] = useState<ChatMode>("docked");
  const chatExpanded = chatMode === "expanded";
  const options = trpc.game.state.queryOptions(undefined, {
    initialData: initial,
    refetchInterval: pollingIntervalMs,
    retry: false,
    gcTime: 0,
  });
  const { queryKey } = options;
  const stateQuery = useQuery(options);
  const state = stateQuery.data ?? initial;
  const { playerId, turn, players } = state;
  const leave = useMutation(
    trpc.game.leave.mutationOptions({
      networkMode: "always",
      onSuccess: () => onExit(),
    }),
  );
  async function update(next: Snapshot) {
    // An older poll can finish after the mutation that advanced this turn.
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData<Snapshot | null>(queryKey, (current) =>
      !current || current.playerId !== next.playerId || current.serverTime > next.serverTime ? current : next,
    );
  }
  const spin = useMutation(trpc.game.spin.mutationOptions({ networkMode: "always", onSuccess: update }));
  const answer = useMutation(trpc.game.answer.mutationOptions({ networkMode: "always", onSuccess: update }));
  const actionError = turn.phase === "waiting" ? spin.error : turn.phase === "choosing" ? answer.error : null;
  const error = stateQuery.error ?? leave.error ?? actionError;
  const unauthorized = error?.data?.code === "UNAUTHORIZED";
  const lost = stateQuery.data === null || playerId !== initial.playerId || error?.data?.code === "NOT_FOUND";
  useEffect(() => {
    if (unauthorized || lost) onExit(unauthorized ? "unauthorized" : "expired");
  }, [unauthorized, lost, onExit]);
  const { mutate: leaveRoom, isPending: leaving } = leave;
  useEffect(() => {
    // Expanded chat handles Back itself.
    if (!leaving && !chatExpanded) return onTelegramBack(() => leaveRoom({ playerId }));
  }, [chatExpanded, leaving, leaveRoom, playerId]);

  const spinner = players.find((player) => player.id === turn.spinner);
  const target = turn.phase === "waiting" ? null : players.find((player) => player.id === turn.target);
  if (!spinner || lost || unauthorized) return null;
  const myTurn = turn.spinner === playerId;
  const paired = myTurn || target?.id === playerId;
  const seconds = Math.max(0, Math.ceil((turn.deadline - state.serverTime) / 1000));
  const time = `0:${String(seconds).padStart(2, "0")}`;
  const canAct = turn.phase === "waiting" ? myTurn : turn.phase === "choosing" && paired && !state.answered;
  const command = { playerId, turnId: turn.turnId };
  const offline = stateQuery.isError || stateQuery.isPaused;
  const disabled = spin.isPending || answer.isPending || leaving || offline;
  const spinnerName = playerName(state, spinner);
  const targetName = target ? playerName(state, target) : "";

  let heading = myTurn ? m.yourTurn() : m.playerTurn({ name: spinnerName });
  let controls = myTurn ? (
    <Button size="lg" className="w-full" disabled={disabled} onClick={() => spin.mutate(command)}>
      <RotateCw aria-hidden size={20} />
      {m.spin()}
    </Button>
  ) : (
    <span className="truncate">{m.waitingForSpin()}</span>
  );

  if (turn.phase === "spinning") {
    controls = <span className="truncate">{heading}</span>;
    heading = m.spinning();
  } else if (turn.phase === "choosing") {
    heading = paired ? m.choose() : m.choosing();
    controls = (
      <span className="truncate">
        {spinnerName} · {targetName}
      </span>
    );
    if (state.answered) {
      heading = m.choiceLocked();
      controls = (
        <>
          <Check size={18} aria-hidden />
          {m.waitingForChoice()}
        </>
      );
    } else if (paired) {
      controls = (
        <>
          <Button
            size="lg"
            variant="negative"
            className="min-w-0 flex-1 px-1 text-base min-[360px]:text-lg"
            disabled={disabled}
            onClick={() => answer.mutate({ ...command, choice: "reject" })}
          >
            <X size={20} aria-hidden />
            {m.reject()}
          </Button>
          <Button
            size="lg"
            variant="positive"
            className="min-w-0 flex-1 px-1 text-base min-[360px]:text-lg"
            disabled={disabled}
            onClick={() => answer.mutate({ ...command, choice: "accept" })}
          >
            <Heart size={20} fill="currentColor" aria-hidden />
            {m.accept()}
          </Button>
        </>
      );
    }
  } else if (turn.phase === "reveal") {
    const { spinnerOutcome, targetOutcome } = turn.result;
    const match = spinnerOutcome === "accept" && targetOutcome === "accept";
    heading = match ? m.match() : m.noMatch();
    controls = (
      <>
        <Outcome name={spinnerName} value={spinnerOutcome} />
        {match && <Heart size={24} className="fill-positive text-positive" aria-hidden />}
        <Outcome name={targetName} value={targetOutcome} />
      </>
    );
  }
  return (
    <main
      ref={trackViewport}
      className="game-frame inset-x-0 mx-auto flex w-full max-w-app flex-col overflow-hidden pt-(--safe-top)"
    >
      {/* Very short screens scroll the game above the chat. */}
      <div
        className={cn(
          "min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto pr-(--safe-right) pl-(--safe-left)",
          chatExpanded ? "hidden" : "flex",
        )}
      >
        <header className="flex items-center justify-between px-5 pt-2">
          <Button
            variant="secondary"
            className="min-h-11 rounded-full px-4"
            disabled={leaving}
            onClick={() => leaveRoom({ playerId })}
          >
            <LogOut aria-hidden size={16} />
            {m.leave()}
          </Button>
          <span className="text-sm font-medium text-muted-foreground tabular-nums">
            {m.roundNumber({ number: turn.turnId })}
          </span>
        </header>
        <section className="flex flex-1 flex-col px-3 pt-2">
          <div className="flex flex-col items-center px-2">
            <h1
              aria-live="polite"
              className="max-w-full truncate text-xl font-semibold tracking-tight min-[360px]:text-2xl"
            >
              {heading}
            </h1>
            <div className="flex max-w-full items-center gap-1.5 text-sm text-muted-foreground tabular-nums">
              {turn.phase === "choosing" && paired && (
                <span className="truncate">{myTurn ? targetName : spinnerName} ·</span>
              )}
              <Timer size={16} className="shrink-0" aria-hidden />
              {time}
            </div>
          </div>
          {/* The bottom padding leaves room for the lowest player's name. */}
          <div className="game-table-area grid min-h-48 flex-1 place-items-center pt-1 pb-5">
            <Table state={state} />
          </div>
        </section>
        <footer className="px-5 pb-2">
          {offline ? (
            <p role="status" className="mb-2 text-center text-sm">
              {m.gameConnecting()}
            </p>
          ) : (
            error &&
            error.data?.code !== "CONFLICT" && (
              <p role="alert" className="mb-2 text-center text-sm">
                {m.gameError()}
              </p>
            )
          )}
          <div
            aria-live="polite"
            className="flex min-h-15 items-center justify-center gap-2 text-center text-sm text-muted-foreground"
          >
            {controls}
          </div>
        </footer>
      </div>
      <Chat
        state={state}
        heading={heading}
        time={time}
        canAct={canAct}
        offline={offline}
        mode={chatMode}
        onModeChange={setChatMode}
      />
    </main>
  );
}
