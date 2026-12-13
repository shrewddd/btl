import { Bot } from "grammy";

export function createBot(token: string) {
  const bot = new Bot(token);

  bot.chatType("private").on("message:text", async (ctx) => {
    await ctx.reply(ctx.message.text, { link_preview_options: { is_disabled: true } });
  });

  bot.catch(({ ctx }) => {
    console.error(`Failed to handle Telegram update ${ctx.update.update_id}`);
  });

  return bot;
}

if (import.meta.main) {
  const token = process.env.BOT_TOKEN?.trim();
  if (!token) throw new Error("Set BOT_TOKEN in bot/.env before starting the bot.");

  const bot = createBot(token);
  const webhook = await bot.api.getWebhookInfo();
  if (webhook.url) throw new Error("This bot already has a webhook. Use a separate development bot.");

  process.once("SIGINT", () => bot.stop());
  process.once("SIGTERM", () => bot.stop());

  await bot.start({
    allowed_updates: ["message"],
    onStart: ({ username }) => console.log(`Listening as @${username}`),
  });
}
