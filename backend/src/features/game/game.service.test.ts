import { expect, test } from "bun:test";
import { messageCooldownMs, messageHistoryLimit, messageMaxLength } from "./chat.config";
import { createGameService } from "./game.service";
import type { Turn } from "./game.type";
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

test("chat shares public messages in order with their sender's profile and server time", () => {
  let time = 100;
  const game = createGameService({ now: () => time });
  const a = game.join(alice);
  const b = game.join(bob);
  expect(a.latestMessageId).toBe(0);
  expect(game.messages(alice.telegramId, a.playerId)).toEqual([]);

  const first = { id: 1, playerId: a.playerId, profile: alice.profile, text: "Hello", sentAt: 100 };
  expect(game.sendMessage(alice.telegramId, a.playerId, "  Hello\n")).toStrictEqual(first);
  time = 200;
  const second = { id: 2, playerId: b.playerId, profile: bob.profile, text: "<b>Hi</b>", sentAt: 200 };
  expect(game.sendMessage(bob.telegramId, b.playerId, "<b>Hi</b>")).toStrictEqual(second);

  const history = game.messages(bob.telegramId, b.playerId);
  expect(history).toStrictEqual([first, second]);
  expect(JSON.stringify(history)).not.toMatch(/123456789|private_handle|telegramId|username|lastSeen/);
  expect(game.messages(alice.telegramId, a.playerId, 1)).toStrictEqual([second]);
  expect(game.messages(alice.telegramId, a.playerId, 2)).toEqual([]);

  const state = game.state(alice.telegramId);
  expect(state?.latestMessageId).toBe(2);
  expect(JSON.stringify(state)).not.toContain("Hello");
});

test("changing returned messages does not affect the room", () => {
  const game = createGameService({ now: () => 0 });
  const { playerId } = game.join(alice);
  const sent = game.sendMessage(alice.telegramId, playerId, "Original");
  const history = game.messages(alice.telegramId, playerId);
  if (typeof sent === "string" || typeof history === "string") throw new Error("Expected messages");
  const expected = structuredClone(sent);

  sent.text = "Changed";
  sent.profile.displayName = "Changed";
  for (const message of history) message.profile.displayName = "Changed";
  history.length = 0;
  expect(game.messages(alice.telegramId, playerId)).toStrictEqual([expected]);
});

test("chat and message IDs are separate for each room", () => {
  const game = createGameService({ capacity: 2, now: () => 0 });
  const a = game.join(alice);
  game.join(bob);
  const c = game.join(carol);
  expect(c.roomId).not.toBe(a.roomId);

  expect(game.sendMessage(alice.telegramId, a.playerId, "Room one")).toMatchObject({ id: 1 });
  expect(game.state(carol.telegramId)?.latestMessageId).toBe(0);
  expect(game.sendMessage(carol.telegramId, c.playerId, "Room two")).toMatchObject({ id: 1 });
  expect(game.messages(carol.telegramId, c.playerId)).toMatchObject([{ text: "Room two" }]);
  expect(game.messages(carol.telegramId, a.playerId)).toBe("missing");
  expect(game.sendMessage(carol.telegramId, a.playerId, "Wrong player")).toBe("missing");
});

test("newcomers receive only the latest messages, including those from players who left", () => {
  let time = 0;
  const game = createGameService({ capacity: 3, now: () => time, randomIndex: () => 0 });
  const a = game.join(alice);
  game.join(bob);
  const total = messageHistoryLimit + 2;
  for (let id = 1; id <= total; id++) {
    time += messageCooldownMs;
    expect(game.sendMessage(alice.telegramId, a.playerId, `Message ${id}`)).toMatchObject({ id });
  }
  game.leave(alice.telegramId, a.playerId);

  const c = game.join(carol);
  expect(c).toMatchObject({ roomId: a.roomId, latestMessageId: total });
  const history = game.messages(carol.telegramId, c.playerId);
  if (history === "missing") throw new Error("Expected messages");
  expect(history.map(({ id }) => id)).toEqual(Array.from({ length: messageHistoryLimit }, (_, index) => index + 3));
  expect(history[0]).toMatchObject({ playerId: a.playerId, profile: alice.profile });
});

test("chat rejects old sessions and starts empty after the room closes", () => {
  let time = 0;
  const game = createGameService({ now: () => time });
  const old = game.join(alice);
  game.sendMessage(alice.telegramId, old.playerId, "Before");
  game.leave(alice.telegramId, old.playerId);
  expect(game.messages(alice.telegramId, old.playerId)).toBe("missing");
  expect(game.sendMessage(alice.telegramId, old.playerId, "Gone")).toBe("missing");

  const fresh = game.join(alice);
  expect(fresh.latestMessageId).toBe(0);
  expect(game.messages(alice.telegramId, old.playerId)).toBe("missing");
  expect(game.sendMessage(alice.telegramId, old.playerId, "Stale")).toBe("missing");
  expect(game.messages(alice.telegramId, fresh.playerId)).toEqual([]);
  time = messageCooldownMs;
  expect(game.sendMessage(alice.telegramId, fresh.playerId, "After")).toMatchObject({ id: 1 });
});

test("rejoining the same room cannot bypass the send cooldown", () => {
  const game = createGameService({ now: () => 0, randomIndex: () => 0 });
  game.join(bob);
  const a = game.join(alice);
  game.sendMessage(alice.telegramId, a.playerId, "First");
  game.leave(alice.telegramId, a.playerId);
  const fresh = game.join(alice);
  expect(fresh.roomId).toBe(a.roomId);
  expect(game.sendMessage(alice.telegramId, fresh.playerId, "Again")).toBe("rateLimited");
});

test("a player who leaves mid-turn loses chat access while still visible", () => {
  const game = createGameService({ now: () => 0, randomIndex: () => 0 });
  const a = game.join(alice);
  game.join(bob);
  game.spin(alice.telegramId, a.playerId, 1);
  game.leave(alice.telegramId, a.playerId);
  expect(game.state(bob.telegramId)?.players[0]?.id).toBe(a.playerId);
  expect(game.messages(alice.telegramId, a.playerId)).toBe("missing");
  expect(game.sendMessage(alice.telegramId, a.playerId, "Still here")).toBe("missing");
});

test("message limits count emoji once and rejected text does not start the cooldown", () => {
  const game = createGameService({ now: () => 0 });
  const { playerId } = game.join(alice);
  const longest = "😀".repeat(messageMaxLength);
  for (const text of ["", " \n\t ", "\u200b", "\u0000", `${longest}😀`, "a".repeat(messageMaxLength + 1)]) {
    expect(game.sendMessage(alice.telegramId, playerId, text)).toBe("invalid");
  }
  expect(game.sendMessage(alice.telegramId, playerId, ` ${longest} `)).toMatchObject({ id: 1, text: longest });
});

test("each player has their own cooldown and rejected sends do not extend it", () => {
  let time = 0;
  const game = createGameService({ now: () => time });
  const a = game.join(alice);
  const b = game.join(bob);
  expect(game.sendMessage(alice.telegramId, a.playerId, "One")).toMatchObject({ id: 1 });
  time = messageCooldownMs - 1;
  expect(game.sendMessage(alice.telegramId, a.playerId, "Too soon")).toBe("rateLimited");
  expect(game.sendMessage(bob.telegramId, b.playerId, "Two")).toMatchObject({ id: 2 });
  time = messageCooldownMs;
  expect(game.sendMessage(alice.telegramId, a.playerId, "Three")).toMatchObject({ id: 3 });
});

test("successful chat reads and sends keep a player active", () => {
  let time = 0;
  const game = createGameService({ now: () => time });
  const { playerId } = game.join(alice);
  time = inactivityMs - 1;
  expect(game.messages(alice.telegramId, playerId)).toEqual([]);
  time += inactivityMs - 1;
  expect(game.sendMessage(alice.telegramId, playerId, "Here")).toMatchObject({ id: 1 });
  time += inactivityMs - 1;
  expect(game.messages(alice.telegramId, playerId)).toHaveLength(1);
  time += inactivityMs;
  expect(game.messages(alice.telegramId, playerId)).toBe("missing");
  expect(game.sendMessage(alice.telegramId, playerId, "Too late")).toBe("missing");
});

test("rejected chat requests do not keep a player active", () => {
  let time = 0;
  const game = createGameService({ now: () => time });
  const { playerId } = game.join(alice);
  game.sendMessage(alice.telegramId, playerId, "Hello");
  time = messageCooldownMs - 1;
  expect(game.sendMessage(alice.telegramId, playerId, "Again")).toBe("rateLimited");
  time = inactivityMs - 1;
  expect(game.sendMessage(alice.telegramId, playerId, " ")).toBe("invalid");
  expect(game.messages(alice.telegramId, "stale")).toBe("missing");
  expect(game.sendMessage(alice.telegramId, "stale", "Hello")).toBe("missing");
  time = inactivityMs;
  expect(game.state(alice.telegramId)).toBeNull();
});

test("everyone can chat in every phase without changing the turn or pending answers", () => {
  let time = 0;
  const game = createGameService({ capacity: 3, now: () => time, randomIndex: () => 0 });
  const a = game.join(alice);
  const members = [
    [alice, a],
    [bob, game.join(bob)],
    [carol, game.join(carol)],
  ] as const;

  function chatDuring(phase: Turn["phase"]) {
    const before = members.map(([user]) => game.state(user.telegramId));
    expect(before[0]?.turn.phase).toBe(phase);
    for (const [user, { playerId }] of members) {
      expect(game.sendMessage(user.telegramId, playerId, phase)).toMatchObject({ text: phase });
      expect(game.messages(user.telegramId, playerId)).not.toBe("missing");
    }
    for (const [index, [user]] of members.entries()) {
      const after = game.state(user.telegramId);
      expect(after?.turn).toEqual(before[index]?.turn);
      expect(after?.answered).toBe(before[index]?.answered);
    }
  }

  chatDuring("waiting");
  time = messageCooldownMs;
  game.spin(alice.telegramId, a.playerId, 1);
  chatDuring("spinning");
  time += spinDurationMs;
  game.answer(alice.telegramId, a.playerId, 1, "accept");
  chatDuring("choosing");
  time += choiceTimeoutMs;
  chatDuring("reveal");
});
