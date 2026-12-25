import { useMutation } from "@tanstack/react-query";
import { ArrowUp, ChevronDown, MessageCircle, Timer } from "lucide-react";
import { type SubmitEvent, useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { onTelegramBack } from "@/lib/telegram";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";
import type { Snapshot } from "./Table";
import { useMessages } from "./useMessages";

const messageMaxLength = 240;

export type ChatMode = "hidden" | "docked" | "expanded";

type Message = ReturnType<typeof useMessages>["messages"][number];

function MessageTime({ sentAt, className }: { sentAt: number; className?: string }) {
  const date = new Date(sentAt);
  return (
    <time dateTime={date.toISOString()} className={cn("text-xs tabular-nums", className)}>
      {date.toLocaleTimeString(getLocale(), { timeStyle: "short" })}
    </time>
  );
}

function MessageRow({ message, own }: { message: Message; own: boolean }) {
  const { displayName, photoUrl } = message.profile;
  return (
    <li className="flex items-start gap-2 text-sm">
      <Avatar className="size-5 text-xs" name={displayName} src={photoUrl} />
      <p className="line-clamp-2 min-w-0 flex-1 wrap-anywhere">
        <bdi
          className={cn(
            "mr-1.5 inline-block max-w-2/5 truncate align-bottom font-semibold",
            own ? "text-positive" : "text-muted-foreground",
          )}
        >
          {own ? m.you() : displayName}
        </bdi>
        <bdi>{message.text}</bdi>
      </p>
      <MessageTime sentAt={message.sentAt} className="hidden leading-5 text-muted-foreground min-[360px]:block" />
    </li>
  );
}

function MessageBubble({ message, own, first }: { message: Message; own: boolean; first: boolean }) {
  const { displayName, photoUrl } = message.profile;
  return (
    <li className={cn("flex gap-2", own && "justify-end", first ? "not-first:mt-4" : "mt-1")}>
      {!own && (
        <div className="w-8 shrink-0">
          {first && <Avatar className="size-8 text-sm" name={displayName} src={photoUrl} />}
        </div>
      )}
      <div className={cn("flex max-w-4/5 min-w-0 flex-col", own ? "items-end" : "items-start")}>
        {first && (
          <span className={own ? "sr-only" : "mb-1 max-w-full truncate px-1 text-xs font-medium text-muted-foreground"}>
            {own ? m.you() : displayName}
          </span>
        )}
        <p
          className={cn(
            "max-w-full rounded-lg px-3 py-2 text-sm leading-relaxed wrap-anywhere whitespace-pre-line",
            own ? "rounded-br-md bg-positive text-primary-foreground" : "rounded-tl-md bg-accent",
          )}
        >
          <bdi>{message.text}</bdi>
          <MessageTime
            sentAt={message.sentAt}
            className={cn("float-right mt-1 ml-2", own ? "text-primary-foreground/70" : "text-muted-foreground")}
          />
        </p>
      </div>
    </li>
  );
}

export function Chat({
  state,
  heading,
  time,
  canAct,
  offline,
  mode,
  onModeChange,
}: {
  state: Snapshot;
  heading: string;
  time: string;
  canAct: boolean;
  offline: boolean;
  mode: ChatMode;
  onModeChange: (mode: ChatMode) => void;
}) {
  const { playerId } = state;
  const expanded = mode === "expanded";
  const [draft, setDraft] = useState("");
  const panel = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const sending = useRef(false);
  const send = useMutation(
    trpc.game.sendMessage.mutationOptions({
      networkMode: "always",
      onSuccess: (_, { text }) => {
        // Keep anything typed while the message was on its way.
        setDraft((current) => (current.startsWith(text) ? current.slice(text.length) : current));
      },
      onSettled: () => {
        sending.current = false;
      },
    }),
  );
  const latestId = Math.max(state.latestMessageId, send.data?.id ?? 0);
  const { messages, behind, refetch, isError, isFetching } = useMessages(playerId, latestId, mode !== "hidden");

  const collapse = useCallback(() => {
    onModeChange("docked");
    // Leaving the input closes the keyboard and lets the next tap expand the chat again.
    panel.current?.focus({ preventScroll: true });
    list.current?.scrollTo({ top: 0 });
  }, [onModeChange]);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing) collapse();
    };
    document.addEventListener("keydown", onKeyDown);
    const stopBack = onTelegramBack(collapse);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      stopBack?.();
    };
  }, [expanded, collapse]);

  // Match the server's Unicode code point limit without expanding a large paste.
  const text = draft.trim();
  const tooLong = text.length > 2 * messageMaxLength || [...text].length > messageMaxLength;
  const disabled = tooLong || !/[^\s\p{Cc}\p{Default_Ignorable_Code_Point}]/u.test(text) || offline || send.isPending;

  function submit(event: SubmitEvent) {
    event.preventDefault();
    // The pending state renders a moment later, so a second Enter could get here first.
    if (disabled || sending.current) return;
    sending.current = true;
    send.mutate({ playerId, text: draft });
    input.current?.focus();
    list.current?.scrollTo({ top: 0 });
  }

  let notice: string | undefined;
  // The docked game already shows its own connection status.
  if (offline) notice = expanded ? m.gameConnecting() : undefined;
  else if (tooLong) notice = m.messageTooLong({ limit: messageMaxLength });
  else if (send.error) notice = send.error.data?.code === "TOO_MANY_REQUESTS" ? m.sendTooFast() : m.sendError();

  return (
    <section
      ref={panel}
      tabIndex={-1}
      aria-label={m.roomChat()}
      className={cn(
        "safe-frame flex flex-col outline-none",
        expanded ? "min-h-0 flex-1" : "shrink-0 rounded-t-xl bg-card shadow-sheet",
        mode === "docked" && "chat-dock",
      )}
    >
      <div className="flex min-h-0 flex-1 flex-col px-5 py-2">
        {expanded && (
          <>
            <p aria-live="polite" className="sr-only">
              {heading}
            </p>
            <Button
              variant={canAct ? "positive" : "secondary"}
              className="min-h-11 max-w-full self-center rounded-full px-4"
              onClick={collapse}
            >
              <span className="truncate">{heading}</span>
              <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
                <Timer aria-hidden size={16} />
                {time}
                <ChevronDown aria-hidden size={16} />
                <span className="sr-only">{m.backToGame()}</span>
              </span>
            </Button>
          </>
        )}
        {mode !== "hidden" && (
          <>
            {/* Reversing the column keeps the newest message in view as the list or keyboard resizes. */}
            <div
              key={mode}
              ref={list}
              role="log"
              aria-label={m.roomChat()}
              className={cn(
                "-mx-5 flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-5",
                expanded ? "my-2" : "mb-2",
              )}
            >
              {messages.length > 0 ? (
                <ol className={cn(!expanded && "space-y-1")}>
                  {messages.map((message, index) =>
                    expanded ? (
                      <MessageBubble
                        key={message.id}
                        message={message}
                        own={message.playerId === playerId}
                        first={messages[index - 1]?.playerId !== message.playerId}
                      />
                    ) : (
                      <MessageRow key={message.id} message={message} own={message.playerId === playerId} />
                    ),
                  )}
                </ol>
              ) : (
                !isError && (
                  <p className="m-auto text-center text-sm text-muted-foreground">
                    {behind ? m.chatLoading() : m.chatEmpty()}
                  </p>
                )
              )}
            </div>
            {isError && !offline && (
              <div role="alert" className="mb-2 flex items-center justify-center gap-3 text-sm">
                {m.chatError()}
                <Button variant="secondary" className="min-h-11 px-4" disabled={isFetching} onClick={() => refetch()}>
                  {m.retry()}
                </Button>
              </div>
            )}
            <p id="chat-notice" role="status" className="text-center text-sm not-empty:mb-2">
              {notice}
            </p>
          </>
        )}
        <form
          className="flex items-center gap-2"
          onSubmit={submit}
          onMouseDown={(event) => {
            // A disabled Send passes a second tap through to the form. Keep the keyboard open.
            if (expanded && event.target !== input.current) event.preventDefault();
          }}
        >
          {!expanded && (
            <Button
              type="button"
              variant="ghost"
              className={cn("order-last min-h-11 rounded-full", mode === "docked" ? "w-11 px-0" : "flex-1 px-3")}
              aria-label={mode === "docked" ? m.hideChat() : undefined}
              aria-expanded={mode === "docked"}
              onClick={() => onModeChange(mode === "docked" ? "hidden" : "docked")}
            >
              {mode === "hidden" && (
                <>
                  <MessageCircle aria-hidden size={18} />
                  {m.chat()}
                  {behind && (
                    <span className="flex min-w-0 items-center gap-1.5 text-positive">
                      <span aria-hidden className="size-2 shrink-0 rounded-full bg-positive" />
                      <span className="truncate">{m.unreadMessages()}</span>
                    </span>
                  )}
                </>
              )}
              <ChevronDown aria-hidden size={21} className={cn(mode === "hidden" && "ml-auto rotate-180")} />
            </Button>
          )}
          {/* Stays mounted in every mode so the draft survives and expanding keeps the keyboard open. */}
          <Input
            ref={input}
            className={cn(mode === "hidden" && "hidden")}
            value={draft}
            onFocus={() => onModeChange("expanded")}
            onChange={(event) => {
              setDraft(event.target.value);
              if (send.isError) send.reset();
            }}
            placeholder={m.messagePlaceholder()}
            aria-label={m.messagePlaceholder()}
            aria-invalid={tooLong}
            aria-describedby="chat-notice"
            autoComplete="off"
            enterKeyHint="send"
          />
          {expanded && (
            <Button type="submit" size="icon" variant="positive" aria-label={m.sendMessage()} disabled={disabled}>
              <ArrowUp aria-hidden size={21} />
            </Button>
          )}
        </form>
      </div>
    </section>
  );
}
