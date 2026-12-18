import { createExpressMiddleware } from "@trpc/server/adapters/express";
import express from "express";
import { checkDatabase } from "./db";
import { env } from "./env";
import { adminService, sponsorService } from "./services";
import { createContextFactory } from "./trpc/context";
import { createAppRouter } from "./trpc/router";

const appRouter = createAppRouter({ admins: adminService, sponsors: sponsorService, checkDatabase });
const app = express();
const createContext = createContextFactory(env.TELEGRAM_BOT_ID, env.ADMIN_API_SECRET);

app.disable("x-powered-by");
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});
app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));

app.listen(env.PORT, () => {
  console.log(`Backend listening on port ${env.PORT}`);
});
