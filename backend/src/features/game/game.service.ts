import { randomUUID } from "node:crypto";
import type { User } from "../users/user.type";
import { bot } from "./bot";
import { messageCooldownMs, messageHistoryLimit } from "./chat.config";
import { messageTextSchema } from "./game.schema";
import type {
  Choice,
  GameOptions,
  HumanPlayer,
  Message,
  Player,
  PlayerId,
  PlayerSession,
  Room,
  Turn,
} from "./game.type";
import { defaultRoomCapacity, inactivityMs } from "./turn.config";
import { createTurnRules, submitChoice } from "./turns";

function isTurnParticipant(turn: Turn, playerId: PlayerId) {
  return turn.phase !== "waiting" && (turn.spinner === playerId || turn.target === playerId);
}

export function createGameService({ capacity = defaultRoomCapacity, now = Date.now, randomIndex }: GameOptions = {}) {
  if (!Number.isInteger(capacity) || capacity < 2) throw new RangeError("Invalid room capacity");
  const rules = createTurnRules({ now, randomIndex });
  const rooms = new Set<Room>();
  const sessions = new Map<number, PlayerSession>();
  // A new player ID on rejoin must not reset the sender's cooldown.
  const nextMessageAt = new Map<number, number>();

  function replace(room: Room, index: number, player: Player, time: number) {
    rules.setPlayers(room, room.players.with(index, player), time);
  }

  function joinRoom(player: HumanPlayer): Room {
    for (const room of rooms) {
      const time = now();
      const turn = rules.advance(room, time);
      if (room.players.some((candidate) => !candidate.isBot && candidate.telegramId === player.telegramId)) continue;

      const index = room.players.findIndex(
        (candidate) =>
          candidate.isBot &&
          candidate.id !== turn.spinner &&
          (turn.phase === "waiting" || candidate.id !== turn.target),
      );
      if (index < 0) continue;
      replace(room, index, player, time);
      return room;
    }
    const players = Array.from({ length: capacity }, (_, index) => (index === 0 ? player : bot(index)));
    const room: Room = {
      id: randomUUID(),
      players,
      turn: rules.firstTurn(players),
      pendingChoices: {},
      messages: [],
    };
    rooms.add(room);
    return room;
  }

  function latestMessageId(room: Room) {
    return room.messages.at(-1)?.id ?? 0;
  }

  function removePlayer({ room, player }: PlayerSession) {
    sessions.delete(player.telegramId);
    const time = now();
    const turn = rules.advance(room, time);
    if (isTurnParticipant(turn, player.id)) {
      player.hasLeft = true;
      if (turn.phase === "choosing") submitChoice(room, player.id, "reject", time);
    } else {
      const index = room.players.indexOf(player);
      replace(room, index, bot(index), time);
    }
    if (room.players.every((candidate) => candidate.isBot || candidate.hasLeft)) rooms.delete(room);
  }

  function expireInactive() {
    const time = now();
    const cutoff = time - inactivityMs;
    for (const session of sessions.values()) {
      if (session.player.lastSeen <= cutoff) removePlayer(session);
    }
    for (const [telegramId, deadline] of nextMessageAt) {
      if (deadline <= time) nextMessageAt.delete(telegramId);
    }
  }

  function snapshot({ room, player }: PlayerSession) {
    player.lastSeen = now();
    const turn = rules.advance(room, player.lastSeen);
    return {
      roomId: room.id,
      playerId: player.id,
      serverTime: player.lastSeen,
      players: room.players.map(({ id, isBot, profile }) => ({ id, isBot, profile: { ...profile } })),
      turn: structuredClone(turn),
      answered: room.pendingChoices[player.id] !== undefined,
      latestMessageId: latestMessageId(room),
    };
  }

  function active(telegramId: number) {
    const session = sessions.get(telegramId);
    if (!session || now() - session.player.lastSeen < inactivityMs) return session;
    removePlayer(session);
  }

  return {
    expireInactive,
    join({ telegramId, profile }: User) {
      expireInactive();
      const existing = sessions.get(telegramId);
      if (existing) return snapshot(existing);
      const player: HumanPlayer = {
        id: randomUUID(),
        isBot: false,
        telegramId,
        lastSeen: now(),
        hasLeft: false,
        profile: { ...profile },
      };
      const session = { room: joinRoom(player), player };
      sessions.set(telegramId, session);
      return snapshot(session);
    },
    state(telegramId: number) {
      const session = active(telegramId);
      return session ? snapshot(session) : null;
    },
    spin(telegramId: number, playerId: PlayerId, turnId: number) {
      const session = active(telegramId);
      if (!session || session.player.id !== playerId) return "missing";
      if (!rules.spin(session.room, turnId, playerId)) return "invalid";
      return snapshot(session);
    },
    answer(telegramId: number, playerId: PlayerId, turnId: number, choice: Choice) {
      const session = active(telegramId);
      if (!session || session.player.id !== playerId) return "missing";
      if (!rules.answer(session.room, turnId, playerId, choice)) return "invalid";
      return snapshot(session);
    },
    messages(telegramId: number, playerId: PlayerId, after = 0) {
      const session = active(telegramId);
      if (!session || session.player.id !== playerId) return "missing";
      session.player.lastSeen = now();
      return structuredClone(session.room.messages.filter((message) => message.id > after));
    },
    sendMessage(telegramId: number, playerId: PlayerId, text: string) {
      const session = active(telegramId);
      if (!session || session.player.id !== playerId) return "missing";
      const parsed = messageTextSchema.safeParse(text);
      if (!parsed.success) return "invalid";

      const { room, player } = session;
      const time = now();
      if (time < (nextMessageAt.get(telegramId) ?? 0)) return "rateLimited";

      const message: Message = {
        id: latestMessageId(room) + 1,
        playerId,
        profile: { ...player.profile },
        text: parsed.data,
        sentAt: time,
      };
      room.messages = [...room.messages, message].slice(-messageHistoryLimit);
      nextMessageAt.set(telegramId, time + messageCooldownMs);
      player.lastSeen = time;
      return structuredClone(message);
    },
    leave(telegramId: number, playerId: PlayerId) {
      const session = active(telegramId);
      if (!session || session.player.id !== playerId) return false;
      removePlayer(session);
      return true;
    },
  };
}
