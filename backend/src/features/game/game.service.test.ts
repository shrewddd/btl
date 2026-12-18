import { expect, test } from "bun:test";
import { createGameService } from "./game.service";
import {
  botChoiceDelayMs,
  botSpinDelayMs,
  choiceTimeoutMs,
  inactivityMs,
  revealDurationMs,
  spinDurationMs,
  spinTimeoutMs,
} from "./turn.config";

const alice = { telegramId: 123456789, username: "private_handle", profile: { displayName: "Alice" } };
const bob = { telegramId: 2, profile: { displayName: "Bob" } };
const carol = { telegramId: 3, profile: { displayName: "Carol" } };
const dave = { telegramId: 4, profile: { displayName: "Dave" } };
const revealAt = spinDurationMs + choiceTimeoutMs;
const nextTurnAt = revealAt + revealDurationMs;

test("players see public profiles without Telegram IDs, handles or activity times", () => {
  const game = createGameService();
  const first = game.join(alice);
  const second = game.join(bob);

  expect(first.players[1]?.profile.displayName).toBe("Bot 2");
  expect(second.players[0]).toStrictEqual({ id: first.playerId, isBot: false, profile: alice.profile });
  expect(JSON.stringify(second)).not.toMatch(/123456789|private_handle|telegramId|username|lastSeen/);
});

test("a new player replaces an idle bot and leaves the target in place to spin next", () => {
  let time = 0;
  const game = createGameService({ capacity: 3, now: () => time, randomIndex: () => 0 });
  const first = game.join(alice);
  game.spin(alice.telegramId, first.playerId, 1);
  const target = first.players[1];

  const second = game.join(bob);
  expect(second.turn).toMatchObject({ phase: "spinning", spinner: first.playerId, target: target?.id });
  expect(second.players[1]).toEqual(target);
  expect(second.players[2]?.id).toBe(second.playerId);

  time = revealAt;
  expect(game.join(carol).roomId).not.toBe(first.roomId);
  time = nextTurnAt;
  expect(game.state(alice.telegramId)?.turn.spinner).toBe(target?.id);
  expect(game.join(dave).roomId).not.toBe(first.roomId);
});

test("leaving brings in a bot, skips the spinner and closes an empty room", () => {
  const game = createGameService({ randomIndex: () => 0 });
  const first = game.join(alice);
  const second = game.join(bob);

  game.leave(alice.telegramId, first.playerId);
  const remaining = game.state(bob.telegramId);
  expect(remaining?.players[0]?.isBot).toBe(true);
  expect(remaining?.turn.turnId).toBe(2);

  game.leave(bob.telegramId, second.playerId);
  expect(game.state(bob.telegramId)).toBeNull();
  expect(game.join(alice).roomId).not.toBe(first.roomId);
});

test("old commands cannot affect a player after rejoining", () => {
  const game = createGameService({ now: () => 0 });
  const old = game.join(alice);
  game.leave(alice.telegramId, old.playerId);
  const fresh = game.join(alice);

  expect(fresh.playerId).not.toBe(old.playerId);
  expect(game.leave(alice.telegramId, old.playerId)).toBe(false);
  expect(game.spin(alice.telegramId, old.playerId, 1)).toBe("missing");
  expect(game.answer(alice.telegramId, old.playerId, 1, "accept")).toBe("missing");
  expect(game.state(alice.telegramId)).toEqual(fresh);
});

test("polling keeps only the caller active", () => {
  let time = 0;
  const game = createGameService({ now: () => time, randomIndex: () => 0 });
  const first = game.join(alice);
  game.join(bob);

  time = inactivityMs - 1;
  game.state(bob.telegramId);
  time = inactivityMs;
  game.expireInactive();
  expect(game.state(alice.telegramId)).toBeNull();
  expect(game.state(bob.telegramId)?.players.filter((player) => !player.isBot)).toHaveLength(1);

  time = 2 * inactivityMs;
  expect(game.state(bob.telegramId)).toBeNull();
  expect(game.join(alice).roomId).not.toBe(first.roomId);
});

test("rejoining skips a room until the previous player has been replaced", () => {
  let time = 0;
  const game = createGameService({ capacity: 3, now: () => time, randomIndex: () => 0 });
  const a = game.join(alice);
  const b = game.join(bob);
  game.spin(alice.telegramId, a.playerId, 1);
  game.leave(alice.telegramId, a.playerId);
  const fresh = game.join(alice);
  expect(fresh.roomId).not.toBe(a.roomId);
  game.leave(alice.telegramId, fresh.playerId);

  time = spinDurationMs;
  game.answer(bob.telegramId, b.playerId, 1, "accept");
  expect(game.state(bob.telegramId)?.turn).toMatchObject({
    phase: "reveal",
    result: { spinnerOutcome: "reject", targetOutcome: "accept" },
  });
  time += revealDurationMs;
  expect(game.join(alice).roomId).toBe(a.roomId);
});

test("leaving during choices immediately rejects and completes the pair's answers", () => {
  let time = 0;
  const game = createGameService({ now: () => time, randomIndex: () => 0 });
  const a = game.join(alice);
  const b = game.join(bob);
  game.spin(alice.telegramId, a.playerId, 1);
  time = spinDurationMs;
  game.answer(alice.telegramId, a.playerId, 1, "accept");
  time += 500;
  game.leave(bob.telegramId, b.playerId);
  expect(game.state(alice.telegramId)?.turn).toMatchObject({
    phase: "reveal",
    deadline: time + revealDurationMs,
    result: { spinnerOutcome: "accept", targetOutcome: "reject" },
  });
});

test("when both leave during the spin, spectators see two rejections as soon as it lands", () => {
  let time = 0;
  const game = createGameService({ capacity: 3, now: () => time, randomIndex: () => 0 });
  const a = game.join(alice);
  const b = game.join(bob);
  game.join(carol);
  game.spin(alice.telegramId, a.playerId, 1);
  game.leave(alice.telegramId, a.playerId);
  game.leave(bob.telegramId, b.playerId);
  expect(game.state(carol.telegramId)?.turn.phase).toBe("spinning");
  time = spinDurationMs + 500;
  const reveal = game.state(carol.telegramId);
  expect(reveal?.turn).toMatchObject({
    phase: "reveal",
    deadline: spinDurationMs + revealDurationMs,
    result: { spinnerOutcome: "reject", targetOutcome: "reject" },
  });
  expect(reveal?.players[0]).not.toHaveProperty("hasLeft");
  time = spinDurationMs + revealDurationMs;
  expect(game.state(carol.telegramId)?.players.map((player) => player.isBot)).toEqual([true, true, false]);
});

test("someone who answers and leaves stays visible until handoff", () => {
  let time = 0;
  const game = createGameService({ capacity: 3, now: () => time, randomIndex: () => 0 });
  const a = game.join(alice);
  const b = game.join(bob);
  game.join(carol);
  game.spin(alice.telegramId, a.playerId, 1);
  time = spinDurationMs;
  game.answer(bob.telegramId, b.playerId, 1, "accept");
  game.leave(bob.telegramId, b.playerId);
  expect(game.state(bob.telegramId)).toBeNull();
  expect(game.join(dave).roomId).not.toBe(a.roomId);
  game.answer(alice.telegramId, a.playerId, 1, "accept");
  const reveal = game.state(carol.telegramId);
  expect(reveal?.turn).toMatchObject({
    phase: "reveal",
    result: { spinnerOutcome: "accept", targetOutcome: "accept" },
  });
  expect(reveal?.players[1]?.id).toBe(b.playerId);
  time += revealDurationMs;
  const next = game.state(carol.telegramId);
  expect(next?.players[1]?.isBot).toBe(true);
  expect(next?.turn.spinner).not.toBe(b.playerId);
  expect(next?.turn.spinner).not.toBe(next?.players[1]?.id);
});

test("after a human times out, the bot spins at its own waiting deadline", () => {
  let time = 0;
  const game = createGameService({ capacity: 2, now: () => time, randomIndex: () => 0 });
  const first = game.join(alice);
  expect(first.turn.deadline).toBe(spinTimeoutMs);

  time = spinTimeoutMs;
  const spinAt = time + botSpinDelayMs;
  expect(game.state(alice.telegramId)?.turn).toMatchObject({
    phase: "waiting",
    spinner: first.players[1]?.id,
    deadline: spinAt,
  });
  time = spinAt;
  expect(game.state(alice.telegramId)?.turn).toMatchObject({ phase: "spinning", spinStartedAt: spinAt });
});

test("a bot spins and both bots choose exactly once even across missed polls", () => {
  let time = 0;
  const draws = [1, 1, 0, 1];
  const game = createGameService({ capacity: 3, now: () => time, randomIndex: () => draws.shift() ?? -1 });
  const first = game.join(alice);
  expect(first.turn.deadline).toBe(botSpinDelayMs);
  time = botSpinDelayMs - 1;
  expect(game.state(alice.telegramId)?.turn.phase).toBe("waiting");
  time = botSpinDelayMs + spinDurationMs + botChoiceDelayMs;
  const reveal = game.state(alice.telegramId);
  expect(reveal?.turn).toMatchObject({
    phase: "reveal",
    spinner: first.players[1]?.id,
    target: first.players[2]?.id,
    result: { spinnerOutcome: "accept", targetOutcome: "reject" },
  });
  expect(game.state(alice.telegramId)).toEqual(reveal);
  time += revealDurationMs;
  expect(game.state(alice.telegramId)?.turn.spinner).toBe(first.players[2]?.id);
});

test("a late poll after the bot answers uses the scheduled reveal time", () => {
  let time = 0;
  const game = createGameService({ capacity: 2, now: () => time, randomIndex: () => 0 });
  const first = game.join(alice);
  game.spin(alice.telegramId, first.playerId, 1);
  time = spinDurationMs;
  game.answer(alice.telegramId, first.playerId, 1, "reject");

  time += botChoiceDelayMs + revealDurationMs;
  expect(game.state(alice.telegramId)?.turn).toMatchObject({
    phase: "waiting",
    turnId: 2,
    spinner: first.players[1]?.id,
    deadline: time + botSpinDelayMs,
  });
});

test("a private bot choice survives a human timeout and clears next round", () => {
  let time = 0;
  const game = createGameService({ now: () => time, randomIndex: () => 0 });
  const a = game.join(alice);
  game.spin(alice.telegramId, a.playerId, 1);
  time = revealAt - 1;
  expect(JSON.stringify(game.state(alice.telegramId))).not.toContain("accept");
  time = revealAt;
  expect(game.answer(alice.telegramId, a.playerId, 1, "accept")).toBe("invalid");
  expect(game.state(alice.telegramId)?.turn).toMatchObject({
    phase: "reveal",
    result: { spinnerOutcome: "timeout", targetOutcome: "accept" },
  });
  time = nextTurnAt;
  expect(game.state(alice.telegramId)?.turn).not.toHaveProperty("result");
});
