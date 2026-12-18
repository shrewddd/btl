import { expect, mock, test } from "bun:test";
import { createAdminService } from "../features/admins/admin.service";
import { createSponsorService } from "../features/sponsors/sponsor.service";
import type { Sponsor } from "../features/sponsors/sponsor.type";
import { createBotRouter } from "./router";

const permanent = { adminId: 693817791 };
const granted = { adminId: 42 };
const sponsor = { telegramId: -1001234567890, handle: "example", spins: 5 };

function setup() {
  const store = {
    hasAdmin: mock(async (id: number) => id === granted.adminId),
    list: mock(async () => [sponsor]),
    add: mock(async (value: Sponsor): Promise<Sponsor | undefined> => value),
    remove: mock(async (id: number) => (id === sponsor.telegramId ? sponsor : undefined)),
  };
  return { store, caller: createBotRouter(createAdminService(store), createSponsorService(store)).createCaller({}) };
}

test("permanent admins bypass the database lookup and stored admins have the same access", async () => {
  const { caller, store } = setup();
  expect(await caller.admins.check(permanent)).toBe(true);
  expect(await caller.sponsors.list(permanent)).toEqual([sponsor]);
  expect(store.hasAdmin).not.toHaveBeenCalled();
  expect(await caller.admins.check(granted)).toBe(true);
  expect(await caller.sponsors.list(granted)).toEqual([sponsor]);
});

test("revoked admins cannot list or change sponsors even after a successful access check", async () => {
  const { caller, store } = setup();
  expect(await caller.admins.check(granted)).toBe(true);
  store.hasAdmin.mockResolvedValue(false);
  expect(await caller.admins.check(granted)).toBe(false);
  await expect(caller.sponsors.list(granted)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(caller.sponsors.add({ ...granted, ...sponsor })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(caller.sponsors.remove({ ...granted, telegramId: sponsor.telegramId })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  expect(store.list).not.toHaveBeenCalled();
  expect(store.add).not.toHaveBeenCalled();
  expect(store.remove).not.toHaveBeenCalled();
});

test("add normalizes handles, strips unrelated fields and reports uniqueness conflicts", async () => {
  const { caller, store } = setup();
  const input = { ...granted, ...sponsor, handle: " @Example ", other: 1 };
  expect(await caller.sponsors.add(input)).toEqual(sponsor);
  expect(store.add).toHaveBeenCalledWith(sponsor);
  store.add.mockResolvedValue(undefined);
  await expect(caller.sponsors.add(input)).rejects.toMatchObject({ code: "CONFLICT" });
});

test("invalid inputs do not reach sponsor storage", async () => {
  const { caller, store } = setup();
  for (const invalid of [
    { adminId: 0 },
    { telegramId: 1 },
    { telegramId: Number.MIN_SAFE_INTEGER - 1 },
    { handle: "@" },
    { handle: "bad-name" },
    { spins: 0 },
    { spins: 1.5 },
    { spins: 2 ** 31 },
  ]) {
    await expect(caller.sponsors.add({ ...permanent, ...sponsor, ...invalid })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  }
  expect(store.add).not.toHaveBeenCalled();
});

test("remove identifies a sponsor by Telegram chat ID and reports missing rows", async () => {
  const { caller } = setup();
  expect(await caller.sponsors.remove({ ...granted, telegramId: sponsor.telegramId })).toEqual(sponsor);
  await expect(caller.sponsors.remove({ ...granted, telegramId: -99 })).rejects.toMatchObject({ code: "NOT_FOUND" });
});
