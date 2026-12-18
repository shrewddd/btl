import { expect, mock, test } from "bun:test";
import type { AppRouter } from "@btl/backend/router";
import { createTRPCClient, httpLink } from "@trpc/client";
import type { Transformer } from "grammy";
import en from "../messages/en.json";
import ru from "../messages/ru.json";
import uk from "../messages/uk.json";
import type { Sponsor } from "./api";
import { createBot } from "./bot";

const sponsor = { telegramId: -1009876543210, handle: "example", spins: 5 };

test("bot translations have identical keys and no blank messages", () => {
  for (const messages of [en, uk, ru]) {
    expect(Object.keys(messages).sort()).toEqual(Object.keys(en).sort());
    for (const text of Object.values(messages)) expect(text).toMatch(/\S/);
  }
});

async function setup(sponsors: Sponsor[] = []) {
  const api = {
    check: mock(async ({ adminId }: { adminId: number }) => adminId === 42),
    list: mock(async () => sponsors),
    add: mock(async (entry: Sponsor) => entry),
    remove: mock(async (_input: { adminId: number; telegramId: number }) => sponsor),
  };
  const transport = httpLink<AppRouter>({
    url: "http://localhost/api/trpc",
    async fetch(url, options) {
      const { pathname, searchParams } = new URL(String(url));
      const raw = options?.body ?? searchParams.get("input");
      const input = raw == null ? undefined : JSON.parse(String(raw));
      const result = (data: unknown) => Response.json({ result: { data } });
      switch (pathname) {
        case "/api/trpc/admins.check":
          return result(await api.check(input));
        case "/api/trpc/sponsors.list":
          expect(input).toBeUndefined();
          return result(await api.list());
        case "/api/trpc/sponsors.add":
          return result(await api.add(input));
        case "/api/trpc/sponsors.remove":
          return result(await api.remove(input));
        default:
          throw new Error(`Unexpected request to ${pathname}`);
      }
    },
  });
  const bot = createBot("offline-test", createTRPCClient<AppRouter>({ links: [transport] }));
  const responses: { text: string; reply_markup?: { keyboard?: { text: string }[][]; remove_keyboard?: boolean } }[] =
    [];
  const lookups: string[] = [];
  bot.api.config.use((async (_previous, method, payload) => {
    if (method === "getMe")
      return { ok: true, result: { id: 1, is_bot: true, first_name: "Test", username: "test_bot" } };
    if (method === "getChat" && "chat_id" in payload) {
      lookups.push(String(payload.chat_id));
      if (payload.chat_id !== "@example") return { ok: false, error_code: 400, description: "chat not found" };
      return { ok: true, result: { type: "channel", id: sponsor.telegramId, username: sponsor.handle } };
    }
    if (method === "sendMessage") responses.push(payload as (typeof responses)[number]);
    return { ok: true, result: true };
  }) as Transformer);
  await bot.init();

  let nextId = 0;
  async function send(text: string, id = 42, language = "en", group = false) {
    const from = { id, first_name: "Alex", is_bot: false, language_code: language };
    const chat = group
      ? { type: "group" as const, id: -2, title: "Test" }
      : { type: "private" as const, id, first_name: "Alex" };
    await bot.handleUpdate({ update_id: ++nextId, message: { chat, from, message_id: nextId, date: 1, text } });
    return responses.at(-1)?.text;
  }
  const buttons = () =>
    responses
      .at(-1)
      ?.reply_markup?.keyboard?.flat()
      .map((button) => button.text);
  return { api, send, responses, buttons, lookups };
}

test("ignores groups, non-admins, idle messages and revoked access", async () => {
  const { send, api, responses } = await setup();
  await send("/admin", 42, "en", true);
  await send("hello");
  await send(en.add);
  await send("/admin", 43);
  await send(en.remove, 43);
  expect(responses).toHaveLength(0);
  expect(api.check.mock.calls).toEqual([[{ adminId: 43 }]]);
  expect(await send("/admin@test_bot")).toBe(en.menu);
  api.check.mockResolvedValue(false);
  await send(en.remove);
  expect(api.list).not.toHaveBeenCalled();
  expect(responses).toHaveLength(1);
});

test("resolves handles, validates rewards and adds only after confirmation", async () => {
  const { send, api, lookups } = await setup();
  await send("/admin");
  await send(en.add);
  expect(await send("a b")).toBe(en.invalidHandle);
  expect(await send("missing")).toBe(en.invalidHandle);
  expect(await send("@ExAmPlE")).toBe(en.askSpins);
  expect(lookups).toEqual(["@missing", "@example"]);
  for (const invalid of ["0", "-1", "1.5", "3e2", "2147483648"]) expect(await send(invalid)).toBe(en.invalidSpins);
  expect(await send("5")).toContain("@example");
  expect(api.add).not.toHaveBeenCalled();
  expect(await send(en.confirm)).toBe(en.added);
  expect(api.add).toHaveBeenCalledWith({ adminId: 42, ...sponsor });
});

test("cancel and /admin discard pending changes, and API errors never report success", async () => {
  const { api, send } = await setup();
  await send("/admin");
  for (const action of [en.cancel, "/admin"]) {
    await send(en.add);
    await send("example");
    await send("5");
    expect(await send(action)).toBe(en.menu);
    await send(en.confirm);
  }
  expect(api.add).not.toHaveBeenCalled();
  api.add.mockRejectedValue(new Error("offline"));
  await send(en.add);
  await send("example");
  await send("5");
  expect(await send(en.confirm)).toBe(en.failed);
});

test("lists rewards and removes a sponsor by Telegram ID from the second page", async () => {
  const entries = Array.from({ length: 10 }, (_, i) => ({ ...sponsor, handle: `name${i}`, telegramId: -i - 1 }));
  const { api, send, buttons } = await setup([...entries, sponsor]);
  await send("/admin");
  expect(await send(en.list)).toContain("11. @example — Spins: 5");
  expect(buttons()).toContain(en.remove);
  await send(en.remove);
  expect(buttons()).not.toContain("@example");
  await send(en.next);
  expect(buttons()).toEqual(["@example", en.previous, en.back]);
  expect(await send("@example")).toContain(en.confirmRemove);
  expect(api.remove).not.toHaveBeenCalled();
  expect(await send(en.confirm)).toBe(en.removed);
  expect(api.remove).toHaveBeenCalledWith({ adminId: 42, telegramId: sponsor.telegramId });
});

test("uses Telegram locale by default, keeps an explicit language until restart and closes on exit", async () => {
  const { send, buttons, responses } = await setup();
  expect(await send("/admin", 42, "uk-UA")).toBe(uk.menu);
  await send(uk.settings, 42, "uk-UA");
  expect(buttons()).toEqual([en.languageName, uk.languageName, ru.languageName, uk.back]);
  expect(await send(ru.languageName, 42, "uk-UA")).toBe(ru.menu);
  await send(ru.exit);
  expect(responses.at(-1)?.reply_markup?.remove_keyboard).toBe(true);
  await send(ru.add);
  expect(responses.at(-1)?.text).toBe(ru.closed);
  expect(await send("/admin")).toBe(ru.menu);
  expect(await (await setup()).send("/admin", 42, "fr")).toBe(en.menu);
});

test("failed list requests return to the menu and an empty list cannot start removal", async () => {
  const { send, api, buttons } = await setup();
  await send("/admin");
  api.list.mockRejectedValueOnce(new Error("offline"));
  expect(await send(en.list)).toBe(en.failed);
  expect(buttons()).toContain(en.remove);
  expect(await send(en.remove)).toBe(en.empty);
  await send(en.confirm);
  expect(api.remove).not.toHaveBeenCalled();
});

test("removal accepts only the current page and cancel discards the selection", async () => {
  const entries = Array.from({ length: 10 }, (_, i) => ({ ...sponsor, handle: `name${i}`, telegramId: -i - 1 }));
  const { send, api } = await setup([...entries, sponsor]);
  await send("/admin");
  await send(en.remove);
  expect(await send("@example")).toBe(en.select);
  await send(en.next);
  await send(en.previous);
  expect(await send("@name0")).toContain(en.confirmRemove);
  expect(await send(en.cancel)).toBe(en.menu);
  await send(en.confirm);
  expect(api.remove).not.toHaveBeenCalled();
});
