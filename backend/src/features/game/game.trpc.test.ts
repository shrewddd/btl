import { expect, test } from "bun:test";
import { createGameService } from "./game.service";
import { createGameRouter } from "./game.trpc";
import { defaultRoomCapacity } from "./turn.config";

function setup(capacity = defaultRoomCapacity) {
  const game = createGameService({ capacity, now: () => 0, randomIndex: () => 0 });
  const router = createGameRouter(game);

  return {
    router,
    guest: router.createCaller({}),
    alice: router.createCaller({ player: { telegramId: 1, profile: { displayName: "Alice" } } }),
    bob: router.createCaller({ player: { telegramId: 2, profile: { displayName: "Bob" } } }),
  };
}

test("a guest cannot play", async () => {
  const { guest } = setup();
  const membershipId = crypto.randomUUID();
  const unauthorized = { code: "UNAUTHORIZED" };

  await expect(guest.join()).rejects.toMatchObject(unauthorized);
  await expect(guest.state()).rejects.toMatchObject(unauthorized);
  await expect(guest.spin({ membershipId, turnId: 1 })).rejects.toMatchObject(unauthorized);
  await expect(guest.leave({ membershipId })).rejects.toMatchObject(unauthorized);
});

test("Alice and Bob see the same spin until Alice leaves", async () => {
  const { alice, bob } = setup();
  expect(await alice.state()).toBeNull();

  const aliceSeat = await alice.join();
  const bobSeat = await bob.join();
  expect(bobSeat.roomId).toBe(aliceSeat.roomId);

  const spin = await alice.spin({ membershipId: aliceSeat.membershipId, turnId: aliceSeat.turn.turnId });
  expect(spin.turn).toMatchObject({ phase: "spinning", target: bobSeat.membershipId });
  expect((await bob.state())?.turn).toEqual(spin.turn);

  expect(await alice.leave({ membershipId: aliceSeat.membershipId })).toBe(true);
  expect(await alice.state()).toBeNull();
});

test("Bob cannot use Alice's membership or spin out of turn", async () => {
  const { alice, bob } = setup();
  const aliceSeat = await alice.join();
  const bobSeat = await bob.join();

  const stolen = { membershipId: aliceSeat.membershipId, turnId: 1 };
  const own = { membershipId: bobSeat.membershipId, turnId: 1 };
  await expect(bob.spin(stolen)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(bob.spin(own)).rejects.toMatchObject({ code: "CONFLICT" });
  expect(await bob.leave({ membershipId: aliceSeat.membershipId })).toBe(false);
  expect(await alice.state()).not.toBeNull();
});

test("the client cannot choose the actor or target, or replay a spin", async () => {
  const { alice } = setup();
  const { membershipId } = await alice.join();
  const spin = { membershipId, turnId: 1 };

  const forgedActor = { ...spin, telegramId: 2 };
  const chosenTarget = { ...spin, target: "bob" };
  await expect(alice.spin(forgedActor)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  await expect(alice.spin(chosenTarget)).rejects.toMatchObject({ code: "BAD_REQUEST" });

  await alice.spin(spin);
  await expect(alice.spin(spin)).rejects.toMatchObject({ code: "CONFLICT" });
});

test.each([6, 10])("concurrent joins fill a room of %i before opening another", async (capacity) => {
  const { router, alice } = setup(capacity);
  const [first, retry] = await Promise.all([alice.join(), alice.join()]);
  expect(retry).toEqual(first);
  expect(first.seats.filter((seat) => seat.isBot)).toHaveLength(capacity - 1);

  const joins = [];
  for (let id = 2; id <= capacity + 1; id++) {
    const player = { telegramId: id, profile: { displayName: "Player" } };
    joins.push(router.createCaller({ player }).join());
  }
  const arrivals = await Promise.all(joins);
  expect(arrivals.filter((room) => room.roomId !== first.roomId)).toHaveLength(1);

  const room = await alice.state();
  expect(room?.seats.every((seat) => !seat.isBot)).toBe(true);
  expect(new Set(room?.seats.map((seat) => seat.id)).size).toBe(capacity);
});
