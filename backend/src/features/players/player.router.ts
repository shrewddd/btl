import { z } from "zod";
import { router } from "../../trpc/init";
import { playerProcedure } from "../../trpc/middleware";

export const playerRouter = router({
  profile: playerProcedure.input(z.void()).query(({ ctx }) => ctx.player.profile),
});
