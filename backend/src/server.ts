import { createExpressMiddleware } from "@trpc/server/adapters/express";
import express from "express";
import { checkDatabase } from "./db";
import { env } from "./env";
import { createPlayerAuth } from "./features/players/player.auth";
import { adminService, sponsorService } from "./services";
import { createAppRouter, createBotRouter } from "./trpc/router";

const appRouter = createAppRouter({ checkDatabase });
const adminRouter = createBotRouter(adminService, sponsorService);

const app = express();
const authenticate = createPlayerAuth(env.TELEGRAM_BOT_ID);

app.disable("x-powered-by");
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});
app.use(
  "/api/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext({ req, res }) {
      res.setHeader("Cache-Control", "private, no-store");
      return { player: authenticate(req.headers.authorization) };
    },
  }),
);
app.use("/admin/trpc", createExpressMiddleware({ router: adminRouter }));

app.listen(env.PORT, () => {
  console.log(`Backend listening on port ${env.PORT}`);
});
