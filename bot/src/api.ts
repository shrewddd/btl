import type { AppRouter } from "@btl/backend/router";
import { createTRPCClient, httpLink, type TRPCClient } from "@trpc/client";
import type { inferRouterOutputs } from "@trpc/server";

export type Sponsor = inferRouterOutputs<AppRouter>["sponsors"]["list"][number];
export type AdminApi = TRPCClient<AppRouter>;

export function adminApi(url = process.env.ADMIN_API_URL?.trim() || "http://127.0.0.1:3001/api/trpc") {
  const secret = process.env.ADMIN_API_SECRET?.trim();
  if (!secret) throw new Error("Set ADMIN_API_SECRET in bot/.env before starting the bot.");

  return createTRPCClient<AppRouter>({
    links: [httpLink({ url, headers: { authorization: `Bearer ${secret}` } })],
  });
}
