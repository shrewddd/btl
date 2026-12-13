import { expect, test } from "bun:test";
import { spinStatus } from "./src/menu/spins";

test("the first spin arrives exactly at the deadline, then one per minute", () => {
  expect(spinStatus(0, 42000, 41999)).toEqual({ count: 0, seconds: 1 });
  expect(spinStatus(0, 42000, 42000)).toEqual({ count: 1, seconds: 60 });
  expect(spinStatus(0, 42000, 165000)).toEqual({ count: 3, seconds: 57 });
});

test("returning after a long pause caps regeneration but keeps bonus spins", () => {
  expect(spinStatus(7, 42000, 900000)).toEqual({ count: 10, seconds: 0 });
  expect(spinStatus(13, 42000, 900000)).toEqual({ count: 13, seconds: 0 });
});
