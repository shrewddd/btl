import { initTRPC, TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { db } from "./db";

const trpc = initTRPC.create();

export const appRouter = trpc.router({
  status: trpc.procedure.query(async () => {
    try {
      await db.execute(sql`select 1`);
      return { connected: true };
    } catch (cause) {
      throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Database unavailable", cause });
    }
  }),
});

export type AppRouter = typeof appRouter;
