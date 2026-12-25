import type { z } from "zod";
import type { User } from "../users/user.type";
import type { choiceSchema } from "./game.schema";
import type { createGameService } from "./game.service";

export type PlayerId = string;
export type Choice = z.infer<typeof choiceSchema>;
type Outcome = Choice | "timeout";

type SpinDetails = { target: PlayerId; spinStartedAt: number; spinEndsAt: number };
type TurnResult = { spinnerOutcome: Outcome; targetOutcome: Outcome };

export type Turn = {
  turnId: number;
  spinner: PlayerId;
  deadline: number;
} & (
  | { phase: "waiting" }
  | (SpinDetails & { phase: "spinning" | "choosing" })
  | (SpinDetails & { phase: "reveal"; result: TurnResult })
);

type PlayerBase = { id: PlayerId; profile: User["profile"] };
export type HumanPlayer = PlayerBase & { isBot: false; telegramId: number; lastSeen: number; hasLeft: boolean };
export type BotPlayer = PlayerBase & { isBot: true };
export type Player = HumanPlayer | BotPlayer;

export type Message = {
  id: number;
  playerId: PlayerId;
  profile: User["profile"];
  text: string;
  sentAt: number;
};

export type Room = {
  id: string;
  players: Player[];
  turn: Turn;
  pendingChoices: Partial<Record<PlayerId, Choice>>;
  messages: Message[];
};

export type PlayerSession = { room: Room; player: HumanPlayer };

export type TurnOptions = {
  now?: () => number;
  randomIndex?: (count: number) => number;
};

export type GameOptions = TurnOptions & {
  capacity?: number;
};

export type GameService = ReturnType<typeof createGameService>;
