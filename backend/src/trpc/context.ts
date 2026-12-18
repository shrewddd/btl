import { timingSafeEqual } from "node:crypto";
import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import { createPlayerAuth } from "../features/players/player.auth";

export function createContextFactory(botId: string | undefined, secret: string | undefined) {
  const authenticatePlayer = createPlayerAuth(botId);
  const expected = secret ? Buffer.from(`Bearer ${secret}`) : undefined;

  return ({ req, res }: CreateExpressContextOptions) => {
    res.setHeader("Cache-Control", "private, no-store");
    const authorization = req.headers.authorization;
    const supplied = Buffer.from(authorization ?? "");
    const isBot = !!expected && supplied.length === expected.length && timingSafeEqual(supplied, expected);
    return { player: authenticatePlayer(authorization), isBot };
  };
}
