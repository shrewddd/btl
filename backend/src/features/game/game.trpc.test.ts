import { expect, test } from "bun:test";
import { createGameService } from "./game.service";
import { createGameRouter } from "./game.trpc";
import { defaultRoomCapacity, spinDurationMs } from "./turn.config";

function setup(capacity = defaultRoomCapacity, now = () => 0) {
  const game = createGameService({ capacity, now, randomIndex: () => 0 });
  const router = createGameRouter(game);

  return {
    router,
    guest: router.createCaller({}),
    alice: router.createCaller({ user: { telegramId: 1, profile: { displayName: "Alice" } } }),
    bob: router.createCaller({ user: { telegramId: 2, profile: { displayName: "Bob" } } }),
  };
}

test("a guest cannot play", async () => {
  const { guest } = setup();
  const playerId = crypto.randomUUID();
  const unauthorized = { code: "UNAUTHORIZED" };

  await expect(guest.join()).rejects.toMatchObject(unauthorized);
  await expect(guest.state()).rejects.toMatchObject(unauthorized);
  await expect(guest.spin({ playerId, turnId: 1 })).rejects.toMatchObject(unauthorized);
  await expect(guest.answer({ playerId, turnId: 1, choice: "accept" })).rejects.toMatchObject(unauthorized);
  await expect(guest.messages({ playerId })).rejects.toMatchObject(unauthorized);
  await expect(guest.sendMessage({ playerId, text: "Hi" })).rejects.toMatchObject(unauthorized);
  await expect(guest.leave({ playerId })).rejects.toMatchObject(unauthorized);
});

test("Alice and Bob see the same spin until Alice leaves", async () => {
  const { alice, bob } = setup();
  expect(await alice.state()).toBeNull();

  const aliceState = await alice.join();
  const bobState = await bob.join();
  expect(bobState.roomId).toBe(aliceState.roomId);

  const spin = await alice.spin({ playerId: aliceState.playerId, turnId: aliceState.turn.turnId });
  expect(spin.turn).toMatchObject({ phase: "spinning", target: bobState.playerId });
  expect((await bob.state())?.turn).toEqual(spin.turn);

  expect(await alice.leave({ playerId: aliceState.playerId })).toBe(true);
  expect(await alice.state()).toBeNull();
});

test("Bob cannot use Alice's player ID or spin out of turn", async () => {
  const { alice, bob } = setup();
  const aliceState = await alice.join();
  const bobState = await bob.join();

  const stolen = { playerId: aliceState.playerId, turnId: 1 };
  const own = { playerId: bobState.playerId, turnId: 1 };
  await expect(bob.spin(stolen)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(bob.spin(own)).rejects.toMatchObject({ code: "CONFLICT" });
  expect(await bob.leave({ playerId: aliceState.playerId })).toBe(false);
  expect(await alice.state()).not.toBeNull();
});

test("the client cannot choose the actor or target, or replay a spin", async () => {
  const { alice } = setup();
  const { playerId } = await alice.join();
  const spin = { playerId, turnId: 1 };

  const forgedActor = { ...spin, telegramId: 2 };
  const chosenTarget = { ...spin, target: "bob" };
  await expect(alice.spin(forgedActor)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  await expect(alice.spin(chosenTarget)).rejects.toMatchObject({ code: "BAD_REQUEST" });

  await alice.spin(spin);
  await expect(alice.spin(spin)).rejects.toMatchObject({ code: "CONFLICT" });
});

test("a player cannot submit a timeout as a choice", async () => {
  const { alice } = setup();
  const { playerId } = await alice.join();
  // @ts-expect-error Only the server can decide a player timed out.
  await expect(alice.answer({ playerId, turnId: 1, choice: "timeout" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
});

test.each([6, 10])("concurrent joins fill a room of %i before opening another", async (capacity) => {
  const { router, alice } = setup(capacity);
  const [first, retry] = await Promise.all([alice.join(), alice.join()]);
  expect(retry).toEqual(first);
  expect(first.players.filter((player) => player.isBot)).toHaveLength(capacity - 1);

  const joins = [];
  for (let id = 2; id <= capacity + 1; id++) {
    const user = { telegramId: id, profile: { displayName: "User" } };
    joins.push(router.createCaller({ user }).join());
  }
  const arrivals = await Promise.all(joins);
  expect(arrivals.filter((room) => room.roomId !== first.roomId)).toHaveLength(1);

  const room = await alice.state();
  expect(room?.players.every((player) => !player.isBot)).toBe(true);
  expect(new Set(room?.players.map((player) => player.id)).size).toBe(capacity);
});

test("only the pair can submit one private choice each, then everyone sees the same result", async () => {
  let time = 0;
  const { alice, bob, router } = setup(3, () => time);
  const spectator = router.createCaller({ user: { telegramId: 3, profile: { displayName: "Carol" } } });
  const a = await alice.join();
  const b = await bob.join();
  const c = await spectator.join();
  const turn = { playerId: a.playerId, turnId: 1 };
  const answer = { ...turn, choice: "accept" as const };
  const conflict = { code: "CONFLICT" };
  await alice.spin(turn);
  await expect(alice.answer(answer)).rejects.toMatchObject(conflict);
  time = spinDurationMs;
  const before = await bob.state();
  const submitted = await alice.answer(answer);
  expect(submitted.answered).toBe(true);
  expect(submitted).not.toHaveProperty("pendingChoices");
  expect((await alice.state())?.answered).toBe(true);
  expect(await bob.state()).toEqual(before);
  expect(JSON.stringify(await spectator.state())).not.toContain("accept");
  await expect(spectator.answer({ ...answer, playerId: c.playerId })).rejects.toMatchObject(conflict);
  await expect(bob.answer(answer)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(alice.answer({ ...answer, choice: "reject" })).rejects.toMatchObject(conflict);
  const result = await bob.answer({ ...answer, playerId: b.playerId, choice: "reject" });
  expect(result.turn.phase).toBe("reveal");
  expect(result.turn).toHaveProperty("result", { spinnerOutcome: "accept", targetOutcome: "reject" });
  expect((await spectator.state())?.turn).toEqual(result.turn);
});

test("Alice and Bob exchange messages and read only what is new", async () => {
  const { alice, bob } = setup();
  const { playerId: aliceId, latestMessageId } = await alice.join();
  const { playerId: bobId } = await bob.join();
  expect(latestMessageId).toBe(0);
  expect(await bob.messages({ playerId: bobId })).toEqual([]);

  const first = await alice.sendMessage({ playerId: aliceId, text: "  Hi Bob  " });
  expect(first).toStrictEqual({
    id: 1,
    playerId: aliceId,
    profile: { displayName: "Alice" },
    text: "Hi Bob",
    sentAt: 0,
  });
  const second = await bob.sendMessage({ playerId: bobId, text: "Hi Alice" });
  expect(second).toMatchObject({ id: 2, playerId: bobId, profile: { displayName: "Bob" } });

  expect(await bob.messages({ playerId: bobId })).toEqual([first, second]);
  expect(await alice.messages({ playerId: aliceId, after: 0 })).toEqual([first, second]);
  expect(await alice.messages({ playerId: aliceId, after: first.id })).toEqual([second]);
  expect(await alice.messages({ playerId: aliceId, after: second.id })).toEqual([]);
  expect((await alice.state())?.latestMessageId).toBe(second.id);
});

test("the client cannot read or send messages as someone else", async () => {
  const { alice, bob } = setup();
  const { playerId: aliceId, roomId } = await alice.join();
  const { playerId: bobId } = await bob.join();
  const missing = { code: "NOT_FOUND" };
  await expect(bob.messages({ playerId: aliceId })).rejects.toMatchObject(missing);
  await expect(bob.sendMessage({ playerId: aliceId, text: "Hi" })).rejects.toMatchObject(missing);

  for (const forged of [{ roomId }, { telegramId: 1 }, { profile: { displayName: "Alice" } }]) {
    const read = { playerId: bobId, ...forged };
    const send = { ...read, text: "Hi" };
    await expect(bob.messages(read)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(bob.sendMessage(send)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  }
  expect(await alice.messages({ playerId: aliceId })).toEqual([]);
});

test("invalid message input is rejected and a full-length emoji message is accepted", async () => {
  const { alice } = setup();
  const { playerId } = await alice.join();
  const badRequest = { code: "BAD_REQUEST" };

  for (const after of [-1, 0.5]) {
    await expect(alice.messages({ playerId, after })).rejects.toMatchObject(badRequest);
  }
  for (const text of ["", " \n ", "😀".repeat(241)]) {
    await expect(alice.sendMessage({ playerId, text })).rejects.toMatchObject(badRequest);
  }
  await expect(alice.messages({ playerId: "alice" })).rejects.toMatchObject(badRequest);
  await expect(alice.sendMessage({ playerId: "alice", text: "Hi" })).rejects.toMatchObject(badRequest);

  const text = "😀".repeat(240);
  expect(await alice.sendMessage({ playerId, text })).toMatchObject({ id: 1, text });
});

test("sending too quickly returns TOO_MANY_REQUESTS until a second has passed", async () => {
  let time = 0;
  const { alice } = setup(defaultRoomCapacity, () => time);
  const { playerId } = await alice.join();
  await alice.sendMessage({ playerId, text: "One" });

  time = 999;
  await expect(alice.sendMessage({ playerId, text: "Two" })).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  time = 1000;
  expect(await alice.sendMessage({ playerId, text: "Two" })).toMatchObject({ id: 2, sentAt: 1000 });
});
