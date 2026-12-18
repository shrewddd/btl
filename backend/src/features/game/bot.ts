import { randomUUID } from "node:crypto";
import type { BotPlayer } from "./game.type";

export function bot(index: number): BotPlayer {
  return { id: randomUUID(), isBot: true, profile: { displayName: `Bot ${index + 1}` } };
}
