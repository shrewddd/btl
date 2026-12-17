import type { Player } from "../players/player.type";
import type { createGameService } from "./game.service";

export type MembershipId = string;

export type Turn = {
  turnId: number;
  spinner: MembershipId;
  deadline: number;
} & ({ phase: "waiting" } | { phase: "spinning" | "choosing" | "reveal"; target: MembershipId; landsAt: number });

export type TurnSeat = { id: MembershipId };
export type Table<S extends TurnSeat = TurnSeat> = { seats: S[]; turn: Turn };

export type TurnOptions = {
  now?: () => number;
  randomIndex?: (count: number) => number;
};

type PublicSeat = TurnSeat & { profile: Player["profile"] };
export type HumanSeat = PublicSeat & { isBot: false; telegramId: number; lastSeen: number };
export type Seat = HumanSeat | (PublicSeat & { isBot: true });

export type Room = Table<Seat> & { id: string };
export type Membership = { room: Room; seat: HumanSeat };

export type GameOptions = TurnOptions & {
  initialRooms?: readonly Room[];
  capacity?: number;
};

export type GameService = ReturnType<typeof createGameService>;
