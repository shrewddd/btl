import { expect, test } from "bun:test";
import type { Transformer } from "grammy";
import { createBot } from "./bot";

test("echoes private text unchanged and ignores group messages and photos", async () => {
  const bot = createBot("offline-test");
  const requests: unknown[] = [];

  bot.api.config.use((async (_previous, method, payload) => {
    if (method === "getMe") return { ok: true, result: { id: 1, is_bot: true, first_name: "Test" } };
    requests.push({ method, payload });
    return { ok: true, result: true };
  }) as Transformer);
  await bot.init();

  const chat = { type: "private", id: 42, first_name: "Alex" } as const;
  const from = { id: chat.id, first_name: chat.first_name, is_bot: false };
  const message = { chat, from, message_id: 1, date: 1, text: "Привіт <3" };
  await bot.handleUpdate({ update_id: 1, message });
  await bot.handleUpdate({ update_id: 2, message: { ...message, chat: { type: "group", id: -2, title: "Test" } } });
  await bot.handleUpdate({ update_id: 3, message: { chat, from, message_id: 3, date: 3, photo: [] } });

  expect(requests).toEqual([
    { method: "sendMessage", payload: expect.objectContaining({ chat_id: chat.id, text: message.text }) },
  ]);
});
