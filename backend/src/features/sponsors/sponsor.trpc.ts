import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { procedure, router } from "../../trpc/init";
import { botProcedure } from "../../trpc/middleware";
import { sponsorIdSchema, sponsorSchema } from "./sponsor.schema";
import type { SponsorService } from "./sponsor.type";

function unwrap<T>(result: T | "forbidden" | "invalid"): T {
  if (result === "forbidden") throw new TRPCError({ code: "FORBIDDEN" });
  if (result === "invalid") throw new TRPCError({ code: "BAD_REQUEST" });
  return result;
}

export function createSponsorRouter(sponsors: SponsorService) {
  return router({
    list: procedure.input(z.void()).query(() => sponsors.list()),
    add: botProcedure.input(sponsorSchema).mutation(async ({ input }) => {
      const result = unwrap(await sponsors.add(input.adminId, input));
      if (result === "duplicate") throw new TRPCError({ code: "CONFLICT", message: "Sponsor already exists" });
      return result;
    }),
    remove: botProcedure.input(sponsorIdSchema).mutation(async ({ input }) => {
      const result = unwrap(await sponsors.remove(input.adminId, input.telegramId));
      if (result === "missing") throw new TRPCError({ code: "NOT_FOUND", message: "Sponsor does not exist" });
      return result;
    }),
  });
}
