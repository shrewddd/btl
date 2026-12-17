import { expect, test } from "bun:test";
import { createTurnRules } from "./turns";

const seats = ["alice", "bot", "bob"];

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
  const roster = seats.map((id) => ({ id }));
  const room = { seats: roster, turn: rules.firstTurn(roster) };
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

test("every seat can spin first and every other seat has exactly one slot in the draw", () => {
  for (const [first, spinner] of seats.entries()) {
    const others = seats.filter((id) => id !== spinner);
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
  expect(rules.spin(room, 1, "bot")).toBe(false);
  expect(rules.spin(room, 1, "outsider")).toBe(false);
  expect(rules.spin(room, 2, "alice")).toBe(false);
  expect(rules.advance(room)).toEqual(initial);
  expect(rules.spin(room, 1, "alice")).toBe(true);
  const flight = rules.advance(room);
  expect(rules.spin(room, 1, "alice")).toBe(false);
  expect(rules.onBothChoicesLocked(room, 1)).toBe(false);
  expect(rules.advance(room)).toEqual(flight);
  expect(at(3_000).phase).toBe("choosing");
  expect(rules.spin(room, 1, "alice")).toBe(false);
  expect(rules.onBothChoicesLocked(room, 0)).toBe(false);
  expect(rules.onBothChoicesLocked(room, 1)).toBe(true);
  expect(rules.onBothChoicesLocked(room, 1)).toBe(false);
  expect(rules.spin(room, 1, "bob")).toBe(false);
  expect(at(6_000).spinner).toBe("bob");
  expect(rules.spin(room, 1, "bob")).toBe(false);
});

test("a last-millisecond spin still gives the pair 15 seconds from landing", () => {
  const { room, rules, setTime, at } = setup(0, 0);
  setTime(14_999);
  expect(rules.spin(room, 1, "alice")).toBe(true);
  expect(rules.advance(room)).toMatchObject({ phase: "spinning", landsAt: 17_999, target: "bot" });
  expect(at(17_998).phase).toBe("spinning");
  expect(at(17_999)).toMatchObject({ phase: "choosing", deadline: 32_999 });
  expect(at(32_998).phase).toBe("choosing");
  setTime(32_999);
  expect(rules.onBothChoicesLocked(room, 1)).toBe(false);
  expect(rules.advance(room)).toMatchObject({ phase: "reveal", deadline: 35_999 });
  expect(at(35_999)).toEqual({ phase: "waiting", turnId: 2, spinner: "bot", deadline: 50_999 });
});

test("a late spin skips the idle spinner even without an intervening timer tick", () => {
  for (const time of [15_000, 15_001]) {
    const { room, rules, setTime, poolSizes } = setup(1, 1);
    setTime(time);
    expect(rules.spin(room, 1, "bot")).toBe(false);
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
  expect(rules.onBothChoicesLocked(room, 1)).toBe(true);
  expect(at(6_999).phase).toBe("reveal");
  expect(at(7_000)).toMatchObject({ phase: "waiting", spinner: "bob", turnId: 2 });
  expect(rules.spin(room, 2, "bob")).toBe(true);
  expect(rules.advance(room)).toMatchObject({ target: "alice" });
  expect(at(28_000)).toMatchObject({ phase: "waiting", spinner: "alice", turnId: 3 });
  expect(rules.spin(room, 1, "alice")).toBe(false);
});

test("an idle seat can change without disturbing the pair or the next turn", () => {
  const { room, rules, at } = setup(0, 1, 0);
  rules.spin(room, 1, "alice");
  const pair = rules.advance(room);
  rules.setSeats(
    room,
    ["alice", "carol", "bob"].map((id) => ({ id })),
  );
  expect(rules.advance(room)).toEqual(pair);
  at(4_000);
  rules.setSeats(
    room,
    ["carol", "bob", "bot-2"].map((id) => ({ id })),
  );
  expect(at(21_000)).toMatchObject({ phase: "waiting", spinner: "bob", turnId: 2 });
  expect(rules.spin(room, 2, "bob")).toBe(true);
  expect(rules.advance(room)).toMatchObject({ target: "carol" });
});

test("departing spinners and targets trigger a fresh draw, never a transfer by position", () => {
  const { room, rules, at, poolSizes } = setup(0, 2, 1, 0);
  at(1_000);
  rules.setSeats(
    room,
    ["bot-2", "bot", "bob"].map((id) => ({ id })),
  );
  expect(rules.advance(room)).toEqual({ phase: "waiting", spinner: "bob", turnId: 2, deadline: 16_000 });
  expect(rules.spin(room, 1, "bot-2")).toBe(false);
  expect(rules.spin(room, 2, "bob")).toBe(true);
  expect(at(19_000)).toMatchObject({ phase: "reveal", target: "bot" });
  rules.setSeats(
    room,
    ["bot-2", "carol", "bob"].map((id) => ({ id })),
  );
  expect(at(22_000)).toMatchObject({ phase: "waiting", spinner: "bot-2", turnId: 3 });
  expect(poolSizes).toEqual([3, 3, 2, 3]);
});

test("rejects undersized or duplicate rosters before drawing", () => {
  const { room, rules } = setup(0, 1);
  for (const invalid of [[], ["alice"], ["alice", "alice"]]) {
    expect(() => rules.firstTurn(invalid.map((id) => ({ id })))).toThrow();
    expect(() =>
      rules.setSeats(
        room,
        invalid.map((id) => ({ id })),
      ),
    ).toThrow();
  }
  expect(rules.spin(room, 1, "alice")).toBe(true);
  expect(rules.advance(room)).toMatchObject({ target: "bob" });
});
