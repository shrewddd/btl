import type { Api } from "grammy";
import type { Sponsor } from "./api";
import type { Messages } from "./language";

export async function resolveSponsor(api: Api, text: string) {
  if (!/^@?[a-zA-Z0-9_]{1,32}$/.test(text)) return;
  const handle = text.replace(/^@/, "").toLowerCase();
  const chat = await api.getChat(`@${handle}`).catch(() => undefined);
  if (chat?.type === "channel" || chat?.type === "supergroup") return { telegramId: chat.id, handle };
}

export function parseSpins(text: string) {
  const spins = Number(text);
  if (/^\d+$/.test(text) && spins > 0 && spins <= 2147483647) return spins;
}

export function sponsorList(m: Messages, sponsors: Sponsor[]) {
  const chunks: string[] = [];
  let message = `${m.list} (${sponsors.length})\n`;
  for (const [index, sponsor] of sponsors.entries()) {
    const line = `\n${index + 1}. @${sponsor.handle} — ${m.spins}: ${sponsor.spins}`;
    if (message.length + line.length > 4096) {
      chunks.push(message);
      message = "";
    }
    message += line;
  }
  chunks.push(message.trim());
  return chunks;
}
