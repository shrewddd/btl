import { randomUUID } from "node:crypto";
import type { Player } from "../players/player.type";
import type { GameOptions, HumanSeat, Membership, MembershipId, Room, Seat } from "./game.type";
import { defaultRoomCapacity, inactivityMs } from "./turn.config";
import { createTurnRules } from "./turns";

function bot(index: number): Seat {
  return { id: randomUUID(), isBot: true, profile: { displayName: `Bot ${index + 1}` } };
}

export function createGameService({
  initialRooms = [],
  capacity = defaultRoomCapacity,
  now = Date.now,
  randomIndex,
}: GameOptions = {}) {
  if (!Number.isInteger(capacity) || capacity < 2) throw new RangeError("Invalid room capacity");
  const rules = createTurnRules({ now, randomIndex });
  const rooms = new Set(structuredClone(initialRooms));
  const members = new Map<number, Membership>();

  for (const room of rooms) {
    for (const seat of room.seats) {
      if (!seat.isBot) members.set(seat.telegramId, { room, seat });
    }
  }

  function replace(room: Room, index: number, seat: Seat) {
    rules.setSeats(room, room.seats.with(index, seat));
  }

  function seatPlayer(seat: HumanSeat): Room {
    for (const room of rooms) {
      const turn = rules.advance(room);
      const index = room.seats.findIndex(
        (s) => s.isBot && s.id !== turn.spinner && (turn.phase === "waiting" || s.id !== turn.target),
      );
      if (index < 0) continue;
      replace(room, index, seat);
      return room;
    }
    const seats = Array.from({ length: capacity }, (_, index) => (index === 0 ? seat : bot(index)));
    const room = { id: randomUUID(), seats, turn: rules.firstTurn(seats) };
    rooms.add(room);
    return room;
  }

  function remove(id: number, { room, seat }: Membership) {
    members.delete(id);
    const index = room.seats.findIndex((s) => s.id === seat.id);
    replace(room, index, bot(index));
    if (room.seats.every((s) => s.isBot)) rooms.delete(room);
  }

  function expireInactive() {
    const cutoff = now() - inactivityMs;
    for (const [id, member] of members) {
      if (member.seat.lastSeen <= cutoff) remove(id, member);
    }
  }

  function snapshot(member: Membership) {
    const { room, seat } = member;
    seat.lastSeen = now();
    return {
      roomId: room.id,
      membershipId: seat.id,
      serverTime: seat.lastSeen,
      seats: room.seats.map((s) => ({ id: s.id, isBot: s.isBot, profile: { ...s.profile } })),
      turn: { ...rules.advance(room, seat.lastSeen) },
    };
  }

  function active(id: number) {
    const member = members.get(id);
    if (!member || now() - member.seat.lastSeen < inactivityMs) return member;
    remove(id, member);
  }

  return {
    exportRooms: () => structuredClone([...rooms]),
    expireInactive,
    join(player: Player) {
      expireInactive();
      const existing = members.get(player.telegramId);
      if (existing) return snapshot(existing);
      const seat: HumanSeat = {
        id: randomUUID(),
        isBot: false,
        telegramId: player.telegramId,
        lastSeen: now(),
        profile: { ...player.profile },
      };
      const member = { room: seatPlayer(seat), seat };
      members.set(player.telegramId, member);
      return snapshot(member);
    },
    state(id: number) {
      const member = active(id);
      return member ? snapshot(member) : null;
    },
    spin(id: number, membershipId: MembershipId, turnId: number) {
      const member = active(id);
      if (!member || member.seat.id !== membershipId) return "missing";
      if (!rules.spin(member.room, turnId, member.seat.id)) return "invalid";
      return snapshot(member);
    },
    leave(id: number, membershipId: MembershipId) {
      const member = active(id);
      if (!member || member.seat.id !== membershipId) return false;
      remove(id, member);
      return true;
    },
  };
}
