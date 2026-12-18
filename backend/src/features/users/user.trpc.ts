import { z } from "zod";
import { router } from "../../trpc/init";
import { userProcedure } from "../../trpc/middleware";

export const userRouter = router({
  profile: userProcedure.input(z.void()).query(({ ctx }) => ctx.user.profile),
});
