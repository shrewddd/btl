import { TRPCError } from "@trpc/server";
import { router } from "../../trpc/init";
import type { adminProcedure } from "../../trpc/middleware";
import { sponsorIdSchema, sponsorSchema } from "./sponsor.schema";
import type { SponsorService } from "./sponsor.service";

export function createAdminSponsorRouter(sponsors: SponsorService, authorized: ReturnType<typeof adminProcedure>) {
  return router({
    list: authorized.query(() => sponsors.list()),
    add: authorized.input(sponsorSchema).mutation(async ({ input }) => {
      const result = await sponsors.add(input);
      if (result === "duplicate") throw new TRPCError({ code: "CONFLICT", message: "Sponsor already exists" });
      return result;
    }),
    remove: authorized.input(sponsorIdSchema).mutation(async ({ input }) => {
      const result = await sponsors.remove(input.telegramId);
      if (result === "missing") throw new TRPCError({ code: "NOT_FOUND", message: "Sponsor does not exist" });
      return result;
    }),
  });
}
