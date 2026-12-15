import type { AdminRouter } from "@btl/backend/router";
import { createTRPCClient, httpLink, type TRPCClient } from "@trpc/client";
import type { inferRouterOutputs } from "@trpc/server";

export type Sponsor = inferRouterOutputs<AdminRouter>["sponsors"]["list"][number];
export type AdminApi = TRPCClient<AdminRouter>;

export function adminApi(url = process.env.ADMIN_API_URL?.trim() || "http://127.0.0.1:3001/admin/trpc") {
  return createTRPCClient<AdminRouter>({ links: [httpLink({ url })] });
}
