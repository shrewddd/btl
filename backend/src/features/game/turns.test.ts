import { expect, test } from "bun:test";
import type { HumanPlayer, Room } from "./game.type";
import { createTurnRules } from "./turns";

const playerIds = ["alice", "dave", "bob"];

function human(id: string, index: number): HumanPlayer {
  return { id, isBot: false, profile: { displayName: id }, telegramId: index + 1, lastSeen: 0, hasLeft: false };
}

function setup(...draws: number[]) {
  let time = 0;
  const poolSizes: number[] = [];
  const rules = createTurnRules({
    now: () => time,
    randomIndex(count) {
      poolSizes.push(count);
      const index = draws.shift();
      if (index === undefined) throw new Error("Unexpected draw");
      return index;
    },
  });
  const players = playerIds.map(human);
  const room: Room = { id: "room", players, turn: rules.firstTurn(players), pendingChoices: {}, messages: [] };
  return {
    room,
    rules,
    poolSizes,
    at(ms: number) {
      time = ms;
      return rules.advance(room);
    },
    setTime(ms: number) {
      time = ms;
    },
  };
}

test("every player can spin first and every other player has exactly one slot in the draw", () => {
  for (const [first, spinner] of playerIds.entries()) {
    const others = playerIds.filter((id) => id !== spinner);
    for (const [index, target] of others.entries()) {
      const { room, rules, poolSizes } = setup(first, index);
      expect(rules.advance(room)).toEqual({ phase: "waiting", turnId: 1, spinner, deadline: 15_000 });
      expect(rules.spin(room, 1, spinner)).toBe(true);
      expect(rules.advance(room)).toMatchObject({ phase: "spinning", spinner, target });
      expect(poolSizes).toEqual([3, 2]);
    }
  }
});

test("rejects out-of-turn, stale and repeated spins without rerolling", () => {
  const { room, rules, at } = setup(0, 1);
  const initial = rules.advance(room);
  expect(rules.spin(room, 1, "dave")).toBe(false);
  expect(rules.spin(room, 1, "outsider")).toBe(false);
  expect(rules.spin(room, 2, "alice")).toBe(false);
  expect(rules.advance(room)).toEqual(initial);
  expect(rules.spin(room, 1, "alice")).toBe(true);
  const flight = rules.advance(room);
  expect(rules.spin(room, 1, "alice")).toBe(false);
  expect(rules.answer(room, 1, "alice", "accept")).toBe(false);
  expect(rules.advance(room)).toEqual(flight);
  expect(at(3_000).phase).toBe("choosing");
  expect(rules.spin(room, 1, "alice")).toBe(false);
  expect(rules.answer(room, 0, "alice", "accept")).toBe(false);
  expect(rules.answer(room, 1, "alice", "accept")).toBe(true);
  expect(rules.answer(room, 1, "bob", "reject")).toBe(true);
  expect(rules.answer(room, 1, "alice", "accept")).toBe(false);
  expect(rules.spin(room, 1, "bob")).toBe(false);
  expect(at(6_000).spinner).toBe("bob");
  expect(rules.spin(room, 1, "bob")).toBe(false);
});

test("a last-millisecond spin still gives the pair 15 seconds from landing", () => {
  const { room, rules, setTime, at } = setup(0, 0);
  setTime(14_999);
  expect(rules.spin(room, 1, "alice")).toBe(true);
  expect(rules.advance(room)).toMatchObject({ phase: "spinning", spinEndsAt: 17_999, target: "dave" });
  expect(at(17_998).phase).toBe("spinning");
  expect(at(17_999)).toMatchObject({ phase: "choosing", deadline: 32_999 });
  expect(at(32_998).phase).toBe("choosing");
  setTime(32_999);
  expect(rules.answer(room, 1, "alice", "accept")).toBe(false);
  expect(rules.advance(room)).toMatchObject({ phase: "reveal", deadline: 35_999 });
  expect(at(35_999)).toEqual({ phase: "waiting", turnId: 2, spinner: "dave", deadline: 50_999 });
});

test("a late spin skips the idle spinner even without an intervening timer tick", () => {
  for (const time of [15_000, 15_001]) {
    const { room, rules, setTime, poolSizes } = setup(1, 1);
    setTime(time);
    expect(rules.spin(room, 1, "dave")).toBe(false);
    expect(rules.advance(room)).toEqual({ phase: "waiting", turnId: 2, spinner: "bob", deadline: 30_000 });
    expect(poolSizes).toEqual([3, 2]);
  }
});

test("delayed updates preserve the same deadlines and handoffs as punctual ones", () => {
  const punctual = setup(0, 0, 1, 0);
  const delayed = setup(0, 0, 1, 0);
  for (const { room, rules } of [punctual, delayed]) rules.spin(room, 1, "alice");
  for (const deadline of [3_000, 18_000, 21_000, 36_000, 51_000]) punctual.at(deadline);
  expect(delayed.at(52_000)).toEqual(punctual.at(52_000));
  expect(delayed.poolSizes).toEqual(punctual.poolSizes);
});

test("early reveal hands off to the target, who can spin straight back", () => {
  const { room, rules, at } = setup(0, 1, 0);
  rules.spin(room, 1, "alice");
  expect(at(4_000)).toMatchObject({ phase: "choosing", deadline: 18_000 });
  expect(rules.answer(room, 1, "alice", "accept")).toBe(true);
  expect(rules.answer(room, 1, "bob", "reject")).toBe(true);
  expect(at(6_999).phase).toBe("reveal");
  expect(at(7_000)).toMatchObject({ phase: "waiting", spinner: "bob", turnId: 2 });
  expect(rules.spin(room, 2, "bob")).toBe(true);
  expect(rules.advance(room)).toMatchObject({ target: "alice" });
  expect(at(28_000)).toMatchObject({ phase: "waiting", spinner: "alice", turnId: 3 });
  expect(rules.spin(room, 1, "alice")).toBe(false);
});

test("an idle player can be replaced without disturbing the pair or the next turn", () => {
  const { room, rules, at } = setup(0, 1, 0);
  rules.spin(room, 1, "alice");
  const pair = rules.advance(room);
  rules.setPlayers(room, ["alice", "carol", "bob"].map(human));
  expect(rules.advance(room)).toEqual(pair);
  at(4_000);
  rules.setPlayers(room, ["carol", "bob", "erin"].map(human));
  expect(at(21_000)).toMatchObject({ phase: "waiting", spinner: "bob", turnId: 2 });
  expect(rules.spin(room, 2, "bob")).toBe(true);
  expect(rules.advance(room)).toMatchObject({ target: "carol" });
});

test("departing spinners and targets trigger a fresh draw, never a transfer by position", () => {
  const { room, rules, at, poolSizes } = setup(0, 2, 1, 0);
  at(1_000);
  rules.setPlayers(room, ["erin", "dave", "bob"].map(human));
  expect(rules.advance(room)).toEqual({ phase: "waiting", spinner: "bob", turnId: 2, deadline: 16_000 });
  expect(rules.spin(room, 1, "erin")).toBe(false);
  expect(rules.spin(room, 2, "bob")).toBe(true);
  expect(at(19_000)).toMatchObject({ phase: "reveal", target: "dave" });
  rules.setPlayers(room, ["erin", "carol", "bob"].map(human));
  expect(at(22_000)).toMatchObject({ phase: "waiting", spinner: "erin", turnId: 3 });
  expect(poolSizes).toEqual([3, 3, 2, 3]);
});

test("rejects undersized or duplicate rosters before drawing", () => {
  const { room, rules } = setup(0, 1);
  for (const invalid of [[], ["alice"], ["alice", "alice"]]) {
    expect(() => rules.firstTurn(invalid.map(human))).toThrow();
    expect(() => rules.setPlayers(room, invalid.map(human))).toThrow();
  }
  expect(rules.spin(room, 1, "alice")).toBe(true);
  expect(rules.advance(room)).toMatchObject({ target: "bob" });
});

test.each([
  ["accept", "accept"],
  ["accept", "reject"],
  ["reject", "accept"],
  ["reject", "reject"],
] as const)("reveals %s and %s together", (spinnerOutcome, targetOutcome) => {
  const { room, rules, at } = setup(0, 1);
  rules.spin(room, 1, "alice");
  at(3_000);
  expect(rules.answer(room, 1, "bob", targetOutcome)).toBe(true);
  expect(room.pendingChoices).toEqual({ bob: targetOutcome });
  expect(room.turn).not.toHaveProperty("result");
  expect(rules.answer(room, 1, "alice", spinnerOutcome)).toBe(true);
  expect(room.pendingChoices).toEqual({});
  expect(room.turn).toMatchObject({ phase: "reveal", result: { spinnerOutcome, targetOutcome } });
  expect(at(6_000)).not.toHaveProperty("result");
});

test("the deadline keeps the submitted choice and clears it before the next turn", () => {
  const { room, rules, at } = setup(0, 1, 0);
  rules.spin(room, 1, "alice");
  at(3_000);
  expect(rules.answer(room, 1, "alice", "reject")).toBe(true);
  expect(at(18_000)).toMatchObject({
    phase: "reveal",
    result: { spinnerOutcome: "reject", targetOutcome: "timeout" },
  });
  expect(room.pendingChoices).toEqual({});

  at(21_000);
  rules.spin(room, 2, "bob");
  at(24_000);
  expect(rules.answer(room, 2, "alice", "accept")).toBe(true);
});

test("two missed choices reveal two timeouts", () => {
  const { room, rules, at } = setup(0, 1);
  rules.spin(room, 1, "alice");
  expect(at(18_000)).toMatchObject({
    phase: "reveal",
    result: { spinnerOutcome: "timeout", targetOutcome: "timeout" },
  });
});
