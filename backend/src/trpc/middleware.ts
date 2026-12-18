import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { procedure } from "./init";

export const playerProcedure = procedure.use(({ ctx, next }) => {
  if (!ctx.player) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({ ctx: { player: ctx.player } });
});

export const botProcedure = procedure
  .use(({ ctx, next }) => {
    if (!ctx.isBot) throw new TRPCError({ code: "UNAUTHORIZED" });
    return next();
  })
  .input(z.object({ adminId: z.int().positive() }));
