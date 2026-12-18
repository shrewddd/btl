import { expect, test } from "bun:test";
import { generateKeyPairSync, sign } from "node:crypto";
import { createUserAuth } from "./user.auth";
import { userRouter } from "./user.trpc";

const botId = "123456789";
const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const authenticate = createUserAuth(botId, publicKey);
const now = 1_800_000_000_000;
const alice = {
  id: 2 ** 40,
  first_name: "Alice + A&B",
  username: "alice_private",
  photo_url: "https://example.org/a.jpg",
};
const bob = { id: 42, first_name: "Bob", username: "bob_private" };

function launch(user = JSON.stringify(alice), date = String(now / 1000)) {
  const message = `${botId}:WebAppData\nauth_date=${date}\nquery_id=abc=\nuser=${user}`;
  const signature = sign(null, Buffer.from(message), privateKey).toString("base64url");
  const fields = new URLSearchParams({ user, signature, query_id: "abc=", auth_date: date, hash: "unused" });
  return `tma ${fields}`;
}

test("two signed launches have independent private identities and public profiles", async () => {
  for (const telegramUser of [alice, bob]) {
    const user = authenticate(launch(JSON.stringify(telegramUser)), now);
    expect(user?.telegramId).toBe(telegramUser.id);
    expect(user?.username).toBe(telegramUser.username);
    const profile = await userRouter.createCaller({ user }).profile();
    expect(JSON.parse(JSON.stringify(profile))).toEqual(
      telegramUser === alice
        ? { displayName: alice.first_name, photoUrl: alice.photo_url }
        : { displayName: bob.first_name },
    );
  }
});

test("launch data must be signed for this bot by the trusted key", () => {
  const header = launch();
  expect(createUserAuth(undefined, publicKey)(header, now)).toBeUndefined();
  expect(createUserAuth("987654321", publicKey)(header, now)).toBeUndefined();
  expect(createUserAuth(botId)(header, now)).toBeUndefined();
  for (const invalid of [
    undefined,
    header.slice(4),
    header.replace("tma ", "Bearer "),
    header.replace("Alice", "Mallory"),
    header.replace("query_id=abc", "query_id=xyz"),
    header.replace("signature=", "missing="),
    header.replace("signature=", "signature=!"),
    `${header}&user=${encodeURIComponent(JSON.stringify(bob))}`,
    `${header}&auth_date=${now / 1000}`,
    `${header}&actorId=42`,
    header.replace("&query_id=", "%0Aquery_id="),
  ]) {
    expect(authenticate(invalid, now)).toBeUndefined();
  }
});

test("a launch expires after one hour and a fresh launch restores access", () => {
  const header = launch();
  const expiry = now + 3_600_000;
  expect(authenticate(header, now - 1000)).toBeUndefined();
  expect(authenticate(header, expiry - 1)?.telegramId).toBe(alice.id);
  expect(authenticate(header, expiry)).toBeUndefined();
  expect(authenticate(launch(JSON.stringify(alice), String(expiry / 1000)), expiry)?.telegramId).toBe(alice.id);
});

test("invalid signed fields cannot produce a user", () => {
  for (const user of [
    "",
    "not-json",
    "null",
    "{}",
    JSON.stringify({ ...alice, id: -1 }),
    JSON.stringify({ ...bob, id: "42" }),
  ]) {
    expect(authenticate(launch(user), now)).toBeUndefined();
  }
  expect(authenticate(launch(undefined, "invalid"), now)).toBeUndefined();
});

test("profile requires a verified user and rejects an actor supplied in the input", async () => {
  await expect(userRouter.createCaller({}).profile()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  const caller = userRouter.createCaller({ user: authenticate(launch(), now) });
  // @ts-expect-error Simulate an untyped client supplying another user's identity.
  await expect(caller.profile({ telegramId: bob.id })).rejects.toMatchObject({ code: "BAD_REQUEST" });
});
