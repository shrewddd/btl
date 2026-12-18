import { createExpressMiddleware } from "@trpc/server/adapters/express";
import express from "express";
import { checkDatabase } from "./db";
import { env } from "./env";
import { cleanupIntervalMs } from "./features/game/turn.config";
import { adminService, gameService, sponsorService } from "./services";
import { createContextFactory } from "./trpc/context";
import { createAppRouter } from "./trpc/router";

const appRouter = createAppRouter({ game: gameService, admins: adminService, sponsors: sponsorService, checkDatabase });
const app = express();
const createContext = createContextFactory(env.TELEGRAM_BOT_ID, env.ADMIN_API_SECRET);

app.disable("x-powered-by");
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});
app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));

setInterval(gameService.expireInactive, cleanupIntervalMs).unref();

app.listen(env.PORT, () => {
  console.log(`Backend listening on port ${env.PORT}`);
});
