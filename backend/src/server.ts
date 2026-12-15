import { createExpressMiddleware } from "@trpc/server/adapters/express";
import express from "express";
import { env } from "./env";
import { adminRouter, appRouter } from "./router";

const app = express();

app.disable("x-powered-by");
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});
app.use("/api/trpc", createExpressMiddleware({ router: appRouter }));
app.use("/admin/trpc", createExpressMiddleware({ router: adminRouter }));

app.listen(env.PORT, () => {
  console.log(`Backend listening on port ${env.PORT}`);
});
