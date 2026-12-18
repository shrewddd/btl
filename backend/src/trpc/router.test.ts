import { expect, mock, test } from "bun:test";
import { once } from "node:events";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import express from "express";
import { createAdminService } from "../features/admins/admin.service";
import { createGameService } from "../features/game/game.service";
import { createSponsorService } from "../features/sponsors/sponsor.service";
import type { Sponsor } from "../features/sponsors/sponsor.type";
import { createContextFactory } from "./context";
import { createAppRouter } from "./router";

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
  const admins = createAdminService(store);
  const router = createAppRouter({
    game: createGameService(),
    admins,
    sponsors: createSponsorService(store, admins),
    checkDatabase: async () => {},
  });
  return { store, router, caller: router.createCaller({ isBot: true }) };
}

test("guests, players and the bot can read complete sponsors without an admin lookup", async () => {
  const { router, caller, store } = setup();
  const player = router.createCaller({ player: { telegramId: 7, profile: { displayName: "Player" } } });
  for (const client of [router.createCaller({}), player, caller]) {
    expect(await client.sponsors.list()).toStrictEqual([sponsor]);
  }
  expect(store.hasAdmin).not.toHaveBeenCalled();
});

test("permanent admins bypass the database lookup and stored admins have the same access", async () => {
  const { caller, store } = setup();
  expect(await caller.admins.check(permanent)).toBe(true);
  expect(await caller.sponsors.add({ ...permanent, ...sponsor })).toEqual(sponsor);
  expect(store.hasAdmin).not.toHaveBeenCalled();
  expect(await caller.admins.check(granted)).toBe(true);
  expect(await caller.sponsors.add({ ...granted, ...sponsor })).toEqual(sponsor);
});

test("revoked admins lose access to sponsor management even after a successful access check", async () => {
  const { caller, store } = setup();
  expect(await caller.admins.check(granted)).toBe(true);
  store.hasAdmin.mockResolvedValue(false);
  expect(await caller.admins.check(granted)).toBe(false);
  await expect(caller.sponsors.add({ ...granted, ...sponsor })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(caller.sponsors.remove({ ...granted, telegramId: sponsor.telegramId })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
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

test("player credentials cannot authorize a supplied admin ID", async () => {
  const { router, store } = setup();
  const player = router.createCaller({ player: { telegramId: 42, profile: { displayName: "Player" } } });
  await expect(player.admins.check(permanent)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  await expect(player.sponsors.add({ ...permanent, ...sponsor })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  await expect(player.sponsors.remove({ ...permanent, telegramId: sponsor.telegramId })).rejects.toMatchObject({
    code: "UNAUTHORIZED",
  });
  expect(store.add).not.toHaveBeenCalled();
  expect(store.remove).not.toHaveBeenCalled();
});

test("only an authenticated caller reaches admin operations", async () => {
  const { store, router } = setup();
  const app = express();
  app.use(
    "/api/trpc",
    createExpressMiddleware({ router, createContext: createContextFactory(undefined, "bot-secret") }),
  );
  app.use(
    "/unconfigured",
    createExpressMiddleware({ router, createContext: createContextFactory(undefined, undefined) }),
  );

  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing test port");
    const base = `http://127.0.0.1:${address.port}`;
    const url = `${base}/api/trpc/admins.check?input=${encodeURIComponent(JSON.stringify(granted))}`;
    const headers = { authorization: "Bearer bot-secret" };

    expect((await fetch(`${base}/api/trpc/status`)).status).toBe(200);
    expect((await fetch(`${base}/api/trpc/player.profile`, { headers })).status).toBe(401);
    expect((await fetch(url)).status).toBe(401);
    const input = encodeURIComponent(JSON.stringify({ 1: granted }));
    const batch = await fetch(`${base}/api/trpc/status,admins.check?batch=1&input=${input}`);
    expect(await batch.json()).toMatchObject([
      { result: { data: { connected: true } } },
      { error: { data: { code: "UNAUTHORIZED" } } },
    ]);
    for (const authorization of ["bot-secret", "Basic bot-secret", "Bearer bad-secret"]) {
      const response = await fetch(`${base}/api/trpc/sponsors.add`, {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ ...granted, ...sponsor }),
      });
      expect(response.status).toBe(401);
    }
    expect((await fetch(`${base}/unconfigured/admins.check`, { headers })).status).toBe(401);
    expect(store.hasAdmin).not.toHaveBeenCalled();

    expect((await fetch(url, { headers })).status).toBe(200);
    expect(store.hasAdmin).toHaveBeenCalledTimes(1);
  } finally {
    server.close();
  }
});
