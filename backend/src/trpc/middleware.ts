import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { procedure } from "./init";

export const userProcedure = procedure.use(({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({ ctx: { user: ctx.user } });
});

export const botProcedure = procedure
  .use(({ ctx, next }) => {
    if (!ctx.isBot) throw new TRPCError({ code: "UNAUTHORIZED" });
    return next();
  })
  .input(z.object({ adminId: z.int().positive() }));
