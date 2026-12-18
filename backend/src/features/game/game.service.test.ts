import { expect, test } from "bun:test";
import { createGameService } from "./game.service";
import { choiceWindowMs, flightMs, inactivityMs, revealMs } from "./turn.config";

const alice = { telegramId: 123456789, username: "private_handle", profile: { displayName: "Alice" } };
const bob = { telegramId: 2, profile: { displayName: "Bob" } };
const carol = { telegramId: 3, profile: { displayName: "Carol" } };
const dave = { telegramId: 4, profile: { displayName: "Dave" } };
const revealAt = flightMs + choiceWindowMs;
const nextTurnAt = revealAt + revealMs;

test("players see public profiles without Telegram IDs, handles or activity times", () => {
  const game = createGameService();
  const first = game.join(alice);
  const second = game.join(bob);

  expect(second.seats[0]).toStrictEqual({ id: first.membershipId, isBot: false, profile: alice.profile });
  expect(JSON.stringify(second)).not.toMatch(/123456789|private_handle|telegramId|username|lastSeen/);
});

test("a new player replaces an idle bot and leaves the target in place to spin next", () => {
  let time = 0;
  const game = createGameService({ capacity: 3, now: () => time, randomIndex: () => 0 });
  const first = game.join(alice);
  game.spin(alice.telegramId, first.membershipId, 1);
  const target = first.seats[1];

  const second = game.join(bob);
  expect(second.turn).toMatchObject({ phase: "spinning", spinner: first.membershipId, target: target?.id });
  expect(second.seats[1]).toEqual(target);
  expect(second.seats[2]?.id).toBe(second.membershipId);

  time = revealAt;
  expect(game.join(carol).roomId).not.toBe(first.roomId);
  time = nextTurnAt;
  expect(game.state(alice.telegramId)?.turn.spinner).toBe(target?.id);
  expect(game.join(dave).roomId).not.toBe(first.roomId);
});

test("leaving frees the seat, skips the spinner and closes an empty room", () => {
  const game = createGameService({ randomIndex: () => 0 });
  const first = game.join(alice);
  const second = game.join(bob);

  game.leave(alice.telegramId, first.membershipId);
  const remaining = game.state(bob.telegramId);
  expect(remaining?.seats[0]?.isBot).toBe(true);
  expect(remaining?.turn.turnId).toBe(2);

  game.leave(bob.telegramId, second.membershipId);
  expect(game.exportRooms()).toEqual([]);
  expect(game.join(alice).roomId).not.toBe(first.roomId);
});

test("old commands cannot affect a new membership", () => {
  const game = createGameService({ now: () => 0 });
  const old = game.join(alice);
  game.leave(alice.telegramId, old.membershipId);
  const fresh = game.join(alice);

  expect(game.leave(alice.telegramId, old.membershipId)).toBe(false);
  expect(game.spin(alice.telegramId, old.membershipId, 1)).toBe("missing");
  expect(game.state(alice.telegramId)).toEqual(fresh);
});

test("polling keeps only the caller active", () => {
  let time = 0;
  const game = createGameService({ now: () => time });
  const first = game.join(alice);
  game.join(bob);

  time = inactivityMs - 1;
  game.state(bob.telegramId);
  time = inactivityMs;
  game.expireInactive();
  expect(game.state(alice.telegramId)).toBeNull();
  expect(game.state(bob.telegramId)?.seats.filter((seat) => !seat.isBot)).toHaveLength(1);

  time = 2 * inactivityMs;
  expect(game.state(bob.telegramId)).toBeNull();
  expect(game.join(alice).roomId).not.toBe(first.roomId);
});

test("restoring rooms mid-spin keeps the original target, deadlines and memberships", () => {
  let time = 0;
  const options = { capacity: 2, now: () => time, randomIndex: () => 0 };
  const game = createGameService(options);
  const first = game.join(alice);
  const second = game.join(bob);
  const other = game.join(carol);
  game.spin(alice.telegramId, first.membershipId, 1);

  const saved = game.exportRooms();
  const initialRooms = JSON.parse(JSON.stringify(saved));
  expect(initialRooms).toEqual(saved);
  game.leave(bob.telegramId, second.membershipId);
  expect(saved[0]?.seats[1]?.id).toBe(second.membershipId);

  const restored = createGameService({ ...options, initialRooms });
  expect(restored.state(alice.telegramId)?.turn).toEqual(saved[0]?.turn);
  expect(restored.spin(alice.telegramId, first.membershipId, 1)).toBe("invalid");

  time = flightMs;
  expect(restored.state(alice.telegramId)?.turn).toMatchObject({ phase: "choosing", deadline: revealAt });
  time = nextTurnAt;
  const state = restored.state(bob.telegramId);
  expect(state?.turn).toMatchObject({ turnId: 2, spinner: second.membershipId });
  expect(JSON.stringify(state)).not.toMatch(/telegramId|lastSeen|username/);
  expect(restored.leave(bob.telegramId, second.membershipId)).toBe(true);

  time = inactivityMs;
  restored.expireInactive();
  expect(restored.exportRooms().map((room) => room.id)).not.toContain(other.roomId);
  time += flightMs;
  restored.expireInactive();
  expect(restored.exportRooms()).toEqual([]);
});
