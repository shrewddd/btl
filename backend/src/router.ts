import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { db } from "./db";
import { adminService, sponsorService } from "./services";
import { createAdminRouter } from "./trpc/admin.router";
import { procedure, router } from "./trpc/init";

export const appRouter = router({
  status: procedure.query(async () => {
    try {
      await db.execute(sql`select 1`);
      return { connected: true };
    } catch (cause) {
      throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Database unavailable", cause });
    }
  }),
});

export type AppRouter = typeof appRouter;

export const adminRouter = createAdminRouter(adminService, sponsorService);
export type AdminRouter = typeof adminRouter;
