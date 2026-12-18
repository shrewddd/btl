import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router } from "../../trpc/init";
import { playerProcedure } from "../../trpc/middleware";
import type { GameService } from "./game.type";

const spinInput = z.strictObject({
  membershipId: z.uuid(),
  turnId: z.int().positive(),
});

const leaveInput = z.strictObject({
  membershipId: z.uuid(),
});

export function createGameRouter(game: GameService) {
  return router({
    join: playerProcedure.input(z.void()).mutation(({ ctx }) => {
      return game.join(ctx.player);
    }),

    state: playerProcedure.input(z.void()).query(({ ctx }) => {
      return game.state(ctx.player.telegramId);
    }),

    spin: playerProcedure.input(spinInput).mutation(({ ctx, input }) => {
      const { membershipId, turnId } = input;
      const result = game.spin(ctx.player.telegramId, membershipId, turnId);

      if (result === "missing") throw new TRPCError({ code: "NOT_FOUND" });
      if (result === "invalid") throw new TRPCError({ code: "CONFLICT" });

      return result;
    }),

    leave: playerProcedure.input(leaveInput).mutation(({ ctx, input }) => {
      return game.leave(ctx.player.telegramId, input.membershipId);
    }),
  });
}
