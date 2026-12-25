import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router } from "../../trpc/init";
import { userProcedure } from "../../trpc/middleware";
import { choiceSchema, messageTextSchema } from "./game.schema";
import type { GameService } from "./game.type";

const leaveInput = z.strictObject({ playerId: z.uuid() });
const spinInput = leaveInput.extend({ turnId: z.int().positive() });
const answerInput = spinInput.extend({ choice: choiceSchema });
const messagesInput = leaveInput.extend({ after: z.int().nonnegative().optional() });
const sendMessageInput = leaveInput.extend({ text: messageTextSchema });

function actionResult(result: ReturnType<GameService["spin" | "answer"]>) {
  if (result === "missing") throw new TRPCError({ code: "NOT_FOUND" });
  if (result === "invalid") throw new TRPCError({ code: "CONFLICT" });
  return result;
}

export function createGameRouter(game: GameService) {
  return router({
    join: userProcedure.input(z.void()).mutation(({ ctx }) => {
      return game.join(ctx.user);
    }),

    state: userProcedure.input(z.void()).query(({ ctx }) => {
      return game.state(ctx.user.telegramId);
    }),

    spin: userProcedure.input(spinInput).mutation(({ ctx, input }) => {
      const { playerId, turnId } = input;
      return actionResult(game.spin(ctx.user.telegramId, playerId, turnId));
    }),

    answer: userProcedure.input(answerInput).mutation(({ ctx, input }) => {
      const { playerId, turnId, choice } = input;
      return actionResult(game.answer(ctx.user.telegramId, playerId, turnId, choice));
    }),

    messages: userProcedure.input(messagesInput).query(({ ctx, input }) => {
      const result = game.messages(ctx.user.telegramId, input.playerId, input.after);
      if (result === "missing") throw new TRPCError({ code: "NOT_FOUND" });
      return result;
    }),

    sendMessage: userProcedure.input(sendMessageInput).mutation(({ ctx, input }) => {
      const result = game.sendMessage(ctx.user.telegramId, input.playerId, input.text);
      if (result === "missing") throw new TRPCError({ code: "NOT_FOUND" });
      if (result === "invalid") throw new TRPCError({ code: "BAD_REQUEST" });
      if (result === "rateLimited") throw new TRPCError({ code: "TOO_MANY_REQUESTS" });
      return result;
    }),

    leave: userProcedure.input(leaveInput).mutation(({ ctx, input }) => {
      return game.leave(ctx.user.telegramId, input.playerId);
    }),
  });
}
