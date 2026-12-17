import { randomInt } from "node:crypto";
import type { MembershipId, Table, Turn, TurnOptions, TurnSeat } from "./game.type";
import { choiceWindowMs, flightMs, revealMs, spinWindowMs } from "./turn.config";

function validateSeats(seats: TurnSeat[]) {
  if (seats.length < 2 || new Set(seats.map((s) => s.id)).size !== seats.length) {
    throw new Error("Bottle turns require at least two distinct occupied seats");
  }
}

function waiting(turnId: number, spinner: MembershipId, time: number): Turn {
  return { phase: "waiting", turnId, spinner, deadline: time + spinWindowMs };
}

export function createTurnRules({ now = Date.now, randomIndex = randomInt }: TurnOptions = {}) {
  function pickSeat(seats: TurnSeat[], exclude?: MembershipId) {
    const eligible = seats.filter((seat) => seat.id !== exclude);
    const seat = eligible[randomIndex(eligible.length)];
    if (!seat) throw new RangeError("Invalid random seat index");
    return seat.id;
  }

  function advance(room: Table, time = now()) {
    while (time >= room.turn.deadline) {
      const { turn, seats } = room;
      switch (turn.phase) {
        case "waiting":
          room.turn = waiting(turn.turnId + 1, pickSeat(seats, turn.spinner), turn.deadline);
          break;
        case "spinning":
          room.turn = { ...turn, phase: "choosing", deadline: turn.landsAt + choiceWindowMs };
          break;
        case "choosing":
          room.turn = { ...turn, phase: "reveal", deadline: turn.deadline + revealMs };
          break;
        case "reveal": {
          const present = seats.some((seat) => seat.id === turn.target);
          room.turn = waiting(turn.turnId + 1, present ? turn.target : pickSeat(seats), turn.deadline);
          break;
        }
      }
    }
    return room.turn;
  }

  return {
    advance,
    firstTurn(seats: TurnSeat[]) {
      validateSeats(seats);
      return waiting(1, pickSeat(seats), now());
    },
    setSeats<S extends TurnSeat>(room: Table<S>, seats: S[]) {
      validateSeats(seats);
      const time = now();
      const turn = advance(room, time);
      room.seats = seats;
      if (turn.phase === "waiting" && !seats.some((s) => s.id === turn.spinner)) {
        room.turn = waiting(turn.turnId + 1, pickSeat(seats), time);
      }
    },
    spin(room: Table, turnId: number, actor: MembershipId) {
      const time = now();
      const turn = advance(room, time);
      if (turn.phase !== "waiting" || turn.turnId !== turnId || turn.spinner !== actor) return false;
      const landsAt = time + flightMs;
      room.turn = { ...turn, phase: "spinning", target: pickSeat(room.seats, actor), landsAt, deadline: landsAt };
      return true;
    },
    onBothChoicesLocked(room: Table, turnId: number) {
      const time = now();
      const turn = advance(room, time);
      if (turn.phase !== "choosing" || turn.turnId !== turnId) return false;
      room.turn = { ...turn, phase: "reveal", deadline: time + revealMs };
      return true;
    },
  };
}
