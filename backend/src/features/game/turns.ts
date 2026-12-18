import { randomInt } from "node:crypto";
import { bot } from "./bot";
import type { Choice, Player, PlayerId, Room, Turn, TurnOptions } from "./game.type";
import {
  botChoiceDelayMs,
  botSpinDelayMs,
  choiceTimeoutMs,
  revealDurationMs,
  spinDurationMs,
  spinTimeoutMs,
} from "./turn.config";

function validatePlayers(players: Player[]) {
  if (players.length < 2 || new Set(players.map((player) => player.id)).size !== players.length) {
    throw new Error("Bottle turns require at least two distinct players");
  }
}

function waiting(turnId: number, spinner: Player, time: number): Turn {
  const delay = spinner.isBot ? botSpinDelayMs : spinTimeoutMs;
  return { phase: "waiting", turnId, spinner: spinner.id, deadline: time + delay };
}

function reveal(room: Room, time: number) {
  const { turn, pendingChoices } = room;
  if (turn.phase !== "choosing") return;

  room.turn = {
    ...turn,
    phase: "reveal",
    deadline: time + revealDurationMs,
    result: {
      spinnerOutcome: pendingChoices[turn.spinner] ?? "timeout",
      targetOutcome: pendingChoices[turn.target] ?? "timeout",
    },
  };
  room.pendingChoices = {};
}

export function submitChoice(room: Room, playerId: PlayerId, choice: Choice, time: number) {
  const { turn, pendingChoices } = room;
  if (turn.phase !== "choosing") return false;
  if (playerId !== turn.spinner && playerId !== turn.target) return false;
  if (pendingChoices[playerId] !== undefined) return false;

  pendingChoices[playerId] = choice;
  if (pendingChoices[turn.spinner] && pendingChoices[turn.target]) reveal(room, time);
  return true;
}

export function createTurnRules({ now = Date.now, randomIndex = randomInt }: TurnOptions = {}) {
  function pickPlayer(players: Player[], exclude?: PlayerId) {
    const eligible = players.filter((player) => player.id !== exclude);
    const player = eligible[randomIndex(eligible.length)];
    if (!player) throw new RangeError("Invalid random player index");
    return player;
  }

  function chooseForBot(): Choice {
    return randomIndex(2) === 0 ? "accept" : "reject";
  }

  function startSpin(room: Room, spinStartedAt: number) {
    const { turn } = room;
    const spinEndsAt = spinStartedAt + spinDurationMs;
    const target = pickPlayer(room.players, turn.spinner).id;
    room.turn = { ...turn, phase: "spinning", target, spinStartedAt, spinEndsAt, deadline: spinEndsAt };
  }

  // Replay due bot actions and deadlines in order, even after a gap between polls.
  function advance(room: Room, time = now()) {
    const isBot = (id: PlayerId) => room.players.some((player) => player.id === id && player.isBot);

    while (true) {
      const { turn, players } = room;

      switch (turn.phase) {
        case "waiting":
          if (time < turn.deadline) return turn;
          if (isBot(turn.spinner)) {
            startSpin(room, turn.deadline);
          } else {
            room.turn = waiting(turn.turnId + 1, pickPlayer(players, turn.spinner), turn.deadline);
          }
          break;

        case "spinning":
          if (time < turn.deadline) return turn;
          room.turn = { ...turn, phase: "choosing", deadline: turn.spinEndsAt + choiceTimeoutMs };
          for (const player of players) {
            if (!player.isBot && player.hasLeft) submitChoice(room, player.id, "reject", turn.spinEndsAt);
          }
          break;

        case "choosing": {
          const choiceAt = turn.spinEndsAt + botChoiceDelayMs;
          if (time >= choiceAt) {
            for (const id of [turn.spinner, turn.target]) {
              if (!isBot(id) || room.pendingChoices[id] !== undefined) continue;
              submitChoice(room, id, chooseForBot(), choiceAt);
            }
            if (room.turn.phase === "reveal") break;
          }

          if (time < turn.deadline) return turn;
          reveal(room, turn.deadline);
          break;
        }

        case "reveal": {
          if (time < turn.deadline) return turn;
          room.players = players.map((player, index) => (!player.isBot && player.hasLeft ? bot(index) : player));
          const nextSpinner = room.players.find((player) => player.id === turn.target) ?? pickPlayer(room.players);
          room.turn = waiting(turn.turnId + 1, nextSpinner, turn.deadline);
          break;
        }
      }
    }
  }

  return {
    advance,
    firstTurn(players: Player[]) {
      validatePlayers(players);
      return waiting(1, pickPlayer(players), now());
    },
    setPlayers(room: Room, players: Player[], time = now()) {
      validatePlayers(players);
      const turn = advance(room, time);
      room.players = players;
      if (turn.phase === "waiting" && !players.some((player) => player.id === turn.spinner)) {
        room.turn = waiting(turn.turnId + 1, pickPlayer(players), time);
      }
    },
    spin(room: Room, turnId: number, playerId: PlayerId) {
      const time = now();
      const turn = advance(room, time);
      if (turn.phase !== "waiting" || turn.turnId !== turnId || turn.spinner !== playerId) return false;
      startSpin(room, time);
      return true;
    },
    answer(room: Room, turnId: number, playerId: PlayerId, choice: Choice) {
      const time = now();
      const turn = advance(room, time);

      if (turn.turnId !== turnId) return false;

      return submitChoice(room, playerId, choice, time);
    },
  };
}
